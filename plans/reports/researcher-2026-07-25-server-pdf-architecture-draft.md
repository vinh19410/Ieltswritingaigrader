# Research synthesis: server PDF pipeline (pre-merge)

Date: 2026-07-25
Scope: EXPANSION — server canonical PDF for download + email; cache; queue; Resend delivery/bounce.
Sources: scout report, prior spike, live code, Resend/Playwright/@react-pdf docs (2026).

## Recommendation (locked draft pending kongming)

**Use `@react-pdf/renderer` as the sole server PDF engine. Do not put Chromium in the API container for v1.**

Rationale:
- Current prod image is Alpine (`apps/api/Dockerfile`); Playwright official Docker is Debian/Ubuntu; Alpine + Chromium is unsupported/fragile.
- Small VPS: Chromium 150–300MB/render + image bloat contradicts prior spike evidence (`plans/reports/spike-server-pdf-email-2026-07-25.md`).
- Expansion needs cache + queue + email without OOM; pure PDF renderer fits in-process with concurrency=1–2.
- Accept **layout redesign** of report (not pixel-parity with html2canvas). Reuse `PdfExportDocument` data model; rewrite print UI as react-pdf Document.

Rejected for v1:
- In-API Puppeteer/Playwright Chromium
- Managed Browserless (new vendor + egress cost) unless Chromium later becomes mandatory
- Reintroducing BullMQ solely for PDF (plan `260628-1353` removed it; Redis remains for payment/leaderboard only)

## Architecture

```text
Owner action (download | email | auto-email)
  → POST /grading/pdf { submissionId | fullTestSessionId, purpose }
  → Auth + ownership
  → Lookup grading_pdf_artifacts by contentKey
  → miss: enqueue render job (Mongo status machine) OR sync render if queue empty & concurrency free
  → @react-pdf renderToBuffer(PdfExportDocument)
  → PutObject R2 (private) + persist artifact meta
  → purpose=download: return authenticated stream / short-lived signed URL
  → purpose=email: Resend attachment from R2 bytes (no client upload)
Resend webhooks → update grading_email_sends deliveryStatus
```

### Data prerequisites (must ship before render)

1. **Full Test durable pair**: persist `full_test_sessions` (or essay fields `fullTestSessionId` + peer task id) so server can rebuild combined PDF. Today only localStorage links two essays.
2. **Snapshot for PDF model**: ensure essay/grading_results carry enough fields for `PdfExportDocument` (prompt, task, type, title optional, rewrite if present). Missing title/imageUrl OK if PDF template degrades gracefully.
3. **Idempotency key**: `{userId, scopeType, scopeId, templateVersion, locale}` — not raw client bytes.

### Storage

- Cloudflare R2 via existing `@aws-sdk/client-s3` pattern in watermark CLI (`R2_*`, `CLOUDFLARE_ACCOUNT_ID`).
- Private bucket keys: `grading-pdf/{userId}/{scopeId}/{templateVersion}.pdf`
- Retention: e.g. 30 days TTL + delete on user request later (stretch).

### Queue (no BullMQ)

- Mongo collection `grading_pdf_jobs`: `queued|rendering|ready|failed`, attempts, nextRunAt, error.
- Worker: `@nestjs/schedule` poll every N seconds **or** in-process EventEmitter kick + global concurrency semaphore (p-limit already in API deps).
- Max concurrent renders: 1 on VPS (config `GRADING_PDF_CONCURRENCY`).
- Sync path allowed for interactive download when queue depth=0 (target <3s); else 202 + poll/status.

### Email API change

- Break multipart upload contract: `POST /grading/email-pdf` body JSON `{ submissionId | fullTestSessionId, mode }` only.
- Server loads/creates artifact then `sendGradingReport`.
- Keep verified primary email, daily cap 3, send-log idempotency.
- Client email + auto-email stop calling `renderGradingPdfToUint8Array`.

### Download UX

- Export button → request server PDF → browser download from auth GET `/grading/pdf/:artifactId` or blob response.
- Keep client html2canvas path as **temporary fallback** behind flag for one release, then remove.

### Resend webhooks

- `POST /webhooks/resend` (public, signature verify via Svix/`resend.webhooks.verify`, raw body).
- Subscribe: `email.delivered`, `email.bounced`, `email.failed`, `email.complained`.
- Update `grading_email_sends` by `messageId` / Resend `email_id`.
- Mirror SePay webhook pattern (fail closed on bad signature).

## Citations

- Resend verify: https://resend.com/docs/webhooks/verify-webhooks-requests
- Resend events: https://resend.com/docs/webhooks/event-types
- Playwright Docker (no Alpine): https://playwright.dev/docs/docker
- react-pdf Node: https://react-pdf.org/ + Nest ESM notes (dynamic import)

## Open design forks for validation

1. Sync-first vs always-202 async for download UX.
2. Whether Full Test session persistence is Phase 1 blocker (recommended: yes).
3. Whether to delete client renderer in same release or behind flag.

## Unresolved questions

Pending researcher/kongming merge; draft recommendation above is provisional until advisory go/no-go.
