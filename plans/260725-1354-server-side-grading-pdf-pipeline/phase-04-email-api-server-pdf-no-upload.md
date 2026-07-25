---
phase: 4
title: "HTML email with R2 PDF link"
status: pending
priority: P1
effort: "1d"
dependencies: [3]
---

# Phase 4: HTML email with R2 PDF link

## Overview

Email/auto-email = HTML/CSS mỏng + **link public R2** tới PDF. Không multipart upload, không Resend PDF attachment bytes.

## Requirements

- Functional: ensure PDF artifact **ready** before Resend (poll/wait ≤15s); if not ready → typed soft-fail (auto-email toast) or 503 for manual send
- Functional: HTML có CTA `Tải báo cáo PDF` → `publicUrl` (never send without pdfUrl)
- Functional: giữ ownership, verified email, daily cap, idempotency
- Copy: không còn “file PDF đính kèm trong email”

## Architecture

```text
POST /grading/email-report { submissionId | fullTestSessionId }
  → ensure PDF → publicUrl
  → gradingReportEmailTemplate({ …summary, pdfUrl: publicUrl })
  → resend.send({ html })  // attachments: none
```

## Related Code Files

- Modify: `grading-email.service.ts`, `notification.service.ts`, `email-templates.ts`
- Modify: controller — drop FileInterceptor; JSON body
- Modify: web email button + auto-email + api-client
- Update docs/architecture

## Implementation Steps

1. Rewrite HTML template: summary bands + link button + disclaimer.
2. `sendGradingReport` removes attachments; requires `pdfUrl`.
3. Service: ensure artifact then send.
4. Web: when the server PDF path is enabled, call the JSON endpoint instead of rendering and uploading; keep the multipart client path reachable while it is disabled.
5. Tests: no attachments; html contains pdfUrl; cap/ownership; disabled-flag keeps the legacy path working.

## Availability Flag

The server pipeline only runs when `GRADING_PDF_PUBLIC_URL` is configured. The API exposes that
state so the web app can pick a path, and the legacy multipart endpoint plus its client renderer
stay in place until a follow-up issue retires them. Never send an email without a working pdfUrl:
when the server path is on but the artifact is not ready within the wait budget, soft-fail rather
than silently falling back.

## Success Criteria

- [ ] Resend payload has zero PDF attachments on the server path.
- [ ] HTML contains absolute https R2 link.
- [ ] Auto-email works without client canvas when the flag is on.
- [ ] With the flag off, existing multipart email still succeeds.

## Security Considerations

- Escape text; link is https only; no open redirect.
- Sending public URL is intentional per product decision.
