# Server PDF via CF Workers + R2 public link email

**Branch:** `develop` (implement on feature branch from develop)  
**Plan:** [plans/260725-1354-server-side-grading-pdf-pipeline/plan.md](plans/260725-1354-server-side-grading-pdf-pipeline/plan.md)  
**Brainstorm report:** None found

## Summary

Replace client `html2canvas` PDF upload email with:

1. **Async PDF generate right after grading** on **Cloudflare Workers + `@react-pdf`** → **R2**
2. **Download** uses **public R2 URL** (`GRADING_PDF_PUBLIC_URL`, separate from image allowlist host)
3. **Email / auto-email** = thin **HTML** + **same public R2 link** (no PDF binary attachment, no UI upload)

## Acceptance criteria

- [ ] After grading, PDF eventually appears on R2 without user click
- [ ] Download and email share the same `publicUrl`
- [ ] Email Resend payload has no PDF attachment bytes; UI never uploads PDF
- [ ] Full Test combined PDF from durable server session; enqueue once (not per `gradeEssay`)
- [ ] Email waits/ensures PDF ready (or soft-fails) before send
- [ ] Worker rejects unauthenticated calls (HMAC); R2 list denied; keys via `crypto.randomUUID()`
- [ ] Focused tests + typecheck; architecture docs updated

## Open questions

None (product/tech forks locked). Ops defaults: retention 90d, email ensure-wait 15s.

## Phases

1. Contracts + shared PdfExportDocument  
2. Full Test session + source loaders  
3. CF Worker react-pdf + R2 + Nest client  
4. HTML email with R2 link  
5. Download CTA → public R2 URL  
6. Post-grade job queue + retention  
7. Resend delivery/bounce webhooks (P2)

## Notes

Red-team ran in-controller after reviewer subagents hit API limits; accepted fixes applied in plan (separate PDF public URL, email ensure-wait, Full Test single enqueue, webhook rawBody, HMAC).
