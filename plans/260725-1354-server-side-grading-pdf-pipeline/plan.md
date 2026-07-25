---
title: "Server PDF in Nest API + R2 public link email"
description: "Post-grade async PDF rendered in the Nest API (@react-pdf) to R2; download + HTML email use public R2 URL; no client PDF upload."
status: pending
priority: P1
effort: "5d"
issue: 83
tags: [feature, api, frontend, infra, pdf, email, r2, expansion]
blockedBy: []
blocks: []
created: 2026-07-25
mode: hard
scope: expansion
---

# Server PDF in Nest API + R2 public link email

## Overview

User-locked product outcome:

1. **PDF** generate **ngay sau grading** (async) bằng **`@react-pdf`** → **R2** public URL.
2. **Download** = public R2 link.
3. **Email/auto-email** = HTML mỏng + **cùng public R2 link** (không binary attach, không upload từ UI).

Rendering runs inside the Nest API, which already owns auth/ownership/Mongo and already talks to R2
through the S3 API. The Cloudflare Worker runtime was dropped after a spike proved `@react-pdf`
cannot run on `workerd` — see Spike Log.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Post-grade async ensure PDF on R2 via Nest + react-pdf | P1 |
| 2 | Download CTA uses public R2 URL | P1 |
| 3 | HTML email includes public R2 PDF link; no client upload | P1 |
| 4 | Durable Full Test session for combined PDF | P1 |
| 5 | Concurrency/retry for PDF render jobs | P1 |
| 6 | Resend delivery/bounce webhooks | P2 — deferred to follow-up issue |
| 7 | Retire client html2canvas from product paths | P2 — deferred; kept as env-flag fallback |

## Decisions (locked for cook)

| Topic | Decision |
|-------|----------|
| Generate timing | **Ngay sau grading** (async job; email/download ensure-if-missing fallback) |
| PDF engine | **`@react-pdf/renderer` inside the Nest API** (Node runtime) + R2 via S3 API |
| Download | Public R2 URL |
| Email | HTML + public R2 link; no Resend PDF bytes; no UI upload |
| Nest role | Load Mongo → build `PdfExportDocument` → render PDF bytes → PutObject R2 → persist artifact meta |
| Fonts | Bundle `NotoSans-Regular.ttf` and register it for every text style; built-in PDF fonts are WinAnsi-only and cannot render Vietnamese |
| R2 client | `@aws-sdk/client-s3` — already an API dependency, already used against R2 in `scripts/remove-youpass-watermarks-batch.ts` |
| Object key | Unguessable `grading-pdfs/{scopeId}/{randomUUID}.pdf` (Node `crypto.randomUUID`, no new dep); list denied; GetObject public |
| R2 domain | **Separate** public host/bucket for grading PDFs (do **not** reuse `R2_PUBLIC_URL` image allowlist host) — e.g. `GRADING_PDF_PUBLIC_URL` |
| Email before PDF ready | Email/auto-email **must** `ensure` (wait/poll ≤ timeout) until artifact `ready` or fail soft — never send HTML without working pdfUrl |
| Full Test enqueue | Enqueue **once** after `full_test_sessions` persist — **not** inside each `gradeEssay` call (Full Test invokes `gradeEssay` twice: `grading.controller.ts:265,282`) |
| Email caps | Keep ownership, verified primary, daily 3, send-log idempotency |
| Queue | Mongo `grading_pdf_jobs` + `@nestjs/schedule` / kick after grade — **no BullMQ** |
| Render concurrency | Cap in-process renders (1–2) so PDF CPU cannot starve API request handling |
| Chromium / Browser Run | **Out** for this plan |
| Client canvas | **Keep as fallback behind env config.** `GRADING_PDF_PUBLIC_URL` set → server PDF path; unset → existing client html2canvas path. Removal deferred to a follow-up issue after the server path is live in production |

## Architecture

```text
POST /grading | /grading/full-test success
  → persist essays (+ full_test_sessions)
  → insert grading_pdf_jobs { queued }
  → scheduler tick / inline kick:
       Nest builds PdfExportDocument
       → react-pdf render (bounded concurrency)
       → PutObject R2 via S3 API
       → artifact { publicUrl, r2Key, ready }

Download: auth ensure-if-missing → open publicUrl
Email: ensure ready → Resend HTML + pdfUrl link
Webhook: Resend → deliveryStatus
```

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contracts + PdfExportDocument shared](./phase-01-start.md) | Pending |
| 2 | [Full Test session + source loaders](./phase-02-full-test-session-pdf-rebuild-data.md) | Pending |
| 3 | [Nest react-pdf render + R2 artifact cache](./phase-03-react-pdf-service-r2-artifact-cache.md) | Pending |
| 4 | [HTML email with R2 link](./phase-04-email-api-server-pdf-no-upload.md) | Pending |
| 5 | [Download CTA → public R2 URL](./phase-05-download-cta-remove-client-upload-path.md) | Pending |
| 6 | [Post-grade job queue + retention](./phase-06-render-queue-concurrency-retention.md) | Pending |
| 7 | [Resend delivery/bounce webhooks](./phase-07-resend-delivery-bounce-webhooks.md) | Deferred — follow-up issue |

Dependencies: **1→2→3→6** (post-grade hook); **4+5 after 3**; **7 after 4**. Phase 4∥5 after 3.

Delivery scope for this implementation run: **phases 1–6**. Phase 7 ships separately.

## Success Criteria

- [ ] After grading, PDF appears on R2 without user click (eventual).
- [ ] Download and email both use same `publicUrl`.
- [ ] On the server path, email has no PDF attachment bytes and the UI never uploads PDF.
- [ ] With `GRADING_PDF_PUBLIC_URL` unset, download and email keep working through the existing client path.
- [ ] Full Test combined PDF from durable session.
- [ ] Vietnamese diacritics render correctly in the generated PDF; focused tests + docs pass.

## Out of Scope

- Cloudflare Workers / Browser Run / Chromium for rendering
- BullMQ
- Nest-primary PDF byte streaming
- Auth-walled PDF (public URL intentional)
- Pixel-parity with html2canvas
- Deleting the client html2canvas code (stays as env-flag fallback; follow-up issue)
- Resend delivery/bounce webhooks (phase 7; follow-up issue)
- Provisioning the R2 bucket and public domain (operator runbook)

## Risks

| Risk | Mitigation |
|------|------------|
| PDF render CPU competes with API request handling | Bounded render concurrency (1–2); render stays off the request path |
| Large Full Test reports slow to render | Cap sections; measure; split only if needed |
| Public URL PII | Unguessable keys; no listing; TTL lifecycle |
| Grade response delayed if sync generate | **Must stay async** — never block grading HTTP on render |
| Missing/partial R2 config silently disables server PDF | Startup validation logs the missing keys; client fallback keeps the feature working |

## Open Questions

None for product/tech fork. Ops defaults in cook: `GRADING_PDF_PUBLIC_URL`, retention **90d**, ensure-wait timeout **15s** for email.

## Red Team Review

### Session — 2026-07-25
**Note:** Parallel reviewer subagents hit API limit; controller ran adversarial review + Fact Checker against live code.

**Findings:** 8 (6 accepted, 2 rejected)
**Severity:** 1 Critical, 3 High, 4 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Public PDF on same host as `R2_PUBLIC_URL` image allowlist | Critical | Accept | Decisions + phase 3 |
| 2 | Auto-email can fire before post-grade PDF ready | High | Accept | Decisions + phase 4/6 |
| 3 | Hooking `gradeEssay` double-enqueues Full Test | High | Accept | Decisions + phase 6 |
| 4 | Resend webhook needs raw body; `main.ts` has none | High | Accept | Phase 7 |
| 5 | Worker secret-only auth weak without HMAC/skew | Medium | Accept | Phase 3 |
| 6 | Contract/caller blast: multipart email path | Medium | Accept | Phase 1/4/5 list |
| 7 | Phase 7 webhooks over scope | Medium | Reject | Already P2; keep |
| 8 | `@react-pdf` on Workers unproven | Medium | Reject | Phase 3 spike already gate |

### Finding details (accepted)

1. **Critical — shared public host:** `R2_PUBLIC_URL` feeds trusted visual hosts (`sample-essay-framework.service.ts:177`, `grading-rewrite-source.ts:43`, `grading-question-source-identity.ts:36`). Student PDFs must use **separate** `GRADING_PDF_PUBLIC_URL`/bucket.
2. **High — email race:** Auto-email today renders client-side immediately (`use-grading-result-auto-email.ts:71-72`). After cutover, post-grade job may still be `queued`. Email path must ensure/wait.
3. **High — Full Test double job:** `submitFullTestGrading` calls `gradeEssay` twice (`grading.controller.ts:265,282`). Enqueue only after session row exists.
4. **High — webhook rawBody:** `NestFactory.create(AppModule)` in `main.ts:17` has no `rawBody: true`. Phase 7 must add route-scoped raw body for Svix verify.
5. **Medium — Worker auth:** Plan HMAC detail required (not bearer-only).
6. **Medium — callers to update:** `api-client.ts:232`, `grading-result-email-button.tsx:131`, `use-grading-result-auto-email.ts:72`, `grading.controller.ts:196-230`, `grading-email.service.ts`, `grading-result-export-button.tsx:91`, contracts `grading-email-contracts.ts:3-7`, plus matching tests.

### Rejected

7. Cutting webhooks — user expansion includes delivery tracking; stays P2 phase 7.
8. Blocking plan on Workers+react-pdf unknown — phase 3 spike is hard gate before wiring email/download.

### Whole-Plan Consistency Sweep

- Files reread: plan.md + phase-01..07
- Decision deltas checked: separate PDF public URL; email ensure-wait; Full Test single enqueue; HMAC; rawBody; randomUUID
- Reconciled stale references: ulid → randomUUID; email attachment language removed from decisions
- Unresolved contradictions: 0

## Validation Log

### Session — 2026-07-25

Red Team Review already carries verification evidence, so the verification pass was limited to
confirming the cited anchors and resolving unverified claims before the interview.

#### Verification Results

- **Tier:** Full (7 phases)
- **Claims checked:** 18 | **Verified:** 17 | **Failed:** 1 | **Unverified:** 0

| Claim | Result |
|-------|--------|
| Full Test calls `gradeEssay` twice | VERIFIED `grading.controller.ts:265,282` |
| `main.ts` creates app without raw body | VERIFIED `apps/api/src/main.ts:17` |
| `R2_PUBLIC_URL` feeds a trusted image-host allowlist | VERIFIED `multimodal-source-policy.ts:73-94`, consumed at `sample-essay-framework.service.ts:172-178`, `grading-rewrite-source.ts:40-44`, `grading-question-source-identity.ts:33-37` |
| `PdfExportDocument` model is pure TS (safe to move into contracts) | VERIFIED `grading-result-pdf-export-model.ts:47-58`, no React/DOM imports |
| Email uploads PDF as multipart then Resend attachment | VERIFIED `grading.controller.ts:196-237`, `notification.service.ts:119-144` |
| `@nestjs/schedule` available with existing cron pattern to copy | VERIFIED `app.module.ts`, `expire-orders.scheduler.ts:12-18` |
| No `workers/` directory or grading-PDF Worker exists | VERIFIED — only `apps/web/wrangler.toml`, `apps/blog/wrangler.toml` (Pages) |
| No S3/R2 client in API runtime | VERIFIED — `@aws-sdk/client-s3` used only by `scripts/remove-youpass-watermarks-batch.ts` |
| Phase 3 says "modify `.env.example` — `R2_PUBLIC_URL`" | FAILED — `apps/api/.env.example` has no `R2_*` keys today even though code reads them; the edit is additive, not a modification |

#### Decisions confirmed

| # | Question | Decision |
|---|----------|----------|
| 1 | Client html2canvas removal vs. Worker availability | **Env flag.** `GRADING_PDF_WORKER_URL` set → server PDF; unset → existing client path. No hard cutover; removal deferred |
| 2 | Phase 7 scope | **Deferred** to a follow-up issue. This run delivers phases 1–6 |
| 3 | Worker spike depth without Cloudflare credentials | **Local `wrangler dev`** (workerd + miniflare R2) must produce a real PDF; production deploy documented as operator runbook |

#### Propagation

- `plan.md`: goals 6–7, decisions table, phases table, out-of-scope, success criteria
- `phase-03`: `.env.example` keys are additions; local workerd spike is the gate
- `phase-04`, `phase-05`: server path guarded by env flag, client path retained as fallback
- `phase-07`: marked deferred

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01` … `phase-07`
- Decision deltas checked: 3 (env-flag fallback, phase 7 deferral, local workerd spike)
- Reconciled stale references: 6 (goal 7 wording, "remove client canvas" decision row, phase 4 step 4, phase 5 step 3 + success criteria, phase 7 status, out-of-scope list)
- Unresolved contradictions: 0

## Spike Log

### Phase 3 runtime spike — 2026-07-25

The phase 3 spike gate ran against a real `wrangler dev` (workerd + miniflare R2) and **failed**.
`@react-pdf/renderer` cannot render on `workerd`. Four blocking layers were hit in sequence, each
one only visible after the previous was worked around:

| # | Failure | Attempted workaround | Outcome |
|---|---------|----------------------|---------|
| 1 | `yoga-layout` inlines WASM as base64 and compiles it at runtime; Workers forbids that (`Wasm code generation disallowed by embedder`) | pnpm override to `workerd-yoga`, which imports the WASM as a static module | Cleared, but introduces a single-maintainer community package into the dependency graph |
| 2 | No usable default font in workerd: `Cannot read properties of null (reading 'unitsPerEm')` in `@react-pdf/textkit` | Bundle `NotoSans-Regular.ttf` as a Wrangler Data module and `Font.register` it | `@react-pdf/font` rejected the `ArrayBuffer`: `dataUrl.indexOf is not a function` |
| 3 | Font loader only accepts a string source | Convert the bundled font to a `data:font/ttf;base64,…` URL | Worker hung; workerd cancelled the request |
| 4 | Hung render | — | Stopped; no further workaround attempted |

Node, by contrast, renders the same template with zero workarounds and no `yoga-layout` override:
a 15,419-byte valid PDF with correct Vietnamese diacritics, verified visually from the rendered page.

#### Decision

| Question | Decision |
|----------|----------|
| PDF runtime after failed Workers spike | **Render in the Nest API (Node).** User approved reversing the earlier "Cloudflare Workers" lock on 2026-07-25 after reviewing the spike evidence |

Consequences:

- `apps/pdf-worker` and the `yoga-layout` → `workerd-yoga` override are removed.
- HMAC request signing between Nest and the Worker is removed — there is no cross-service hop left.
- The env gate becomes `GRADING_PDF_PUBLIC_URL` instead of `GRADING_PDF_WORKER_URL`; the
  user-approved mechanism (env config present → server path, absent → client fallback) is unchanged,
  only the key name follows the new architecture.
- Red-team finding 8 ("`@react-pdf` on Workers unproven", originally rejected because the spike was
  the gate) is now **confirmed by the spike** and resolved by this runtime change.
- Red-team finding 5 (Worker secret auth needs HMAC) is **moot** — no Worker endpoint exists.
- Rendering CPU moves to the VPS. Accepted: render is async, off the request path, and capped at
  1–2 concurrent jobs.

## Citations

- https://react-pdf.org/
- https://developers.cloudflare.com/r2/
- https://developers.cloudflare.com/r2/api/s3/api/
- Plan reports: `plans/reports/scout-2026-07-25-server-pdf-pipeline.md`, `researcher-2026-07-25-server-pdf-research-merge.md`

<!-- slug: server-side-grading-pdf-pipeline -->
