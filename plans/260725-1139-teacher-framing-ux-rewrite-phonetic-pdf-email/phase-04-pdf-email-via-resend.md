---
phase: 4
title: "PDF email via Resend"
status: completed
priority: P1
effort: "1.5d"
dependencies: []
---

# Phase 4: PDF email via Resend

## Overview

Let signed-in owners email the grading PDF to their verified Clerk primary email using the existing client PDF renderer, multipart upload, Mongo daily cap, and Resend attachments.

## Requirements

- Functional: Results UI “Gửi PDF đến email” / “Email PDF” beside Export PDF; owner-only; hidden when `readOnly` / guest.
- Functional: `renderGradingPdfToUint8Array` shared with download path; email may use lower capture scale if needed to stay under size cap.
- Functional: `POST /grading/email-pdf` multipart: `file` + required `submissionId`; AuthGuard; verify submission owned by caller; reject non-`%PDF-` magic; **server-derived** filename (ignore client filename).
- Functional: Cap decoded PDF **8 MB**; Mongo counter collection key `{ userId, dateKey }` unique, limit **3/day** → HTTP **429** + `Retry-After`.
- Functional: Recipient = Clerk primary verified email; else **422**. Resend failure → **502**; `sendGradingReport` awaits and **rethrows** (do not mirror payment receipt `.catch` swallow).
- Functional: Log Resend message id for diagnosis.
- Non-functional: Reuse Resend API key / `noreply@writebuddy.vn`.

## Architecture

```text
UI → renderGradingPdfToUint8Array → FormData(file, submissionId)
  → AuthGuard → ownership → magic → Mongo daily cap
  → sendGradingReport (await) → Resend attachment
```

No Chromium. No global JSON body-limit bump.

## Related Code Files

- Create: grading report email HTML template beside existing payment templates
- Modify: `apps/api/src/notification/notification.service.ts` — `getVerifiedPrimaryEmail` + `sendGradingReport`
- Modify: `apps/api/src/grading/grading.controller.ts` — multipart route (mirror `from-file` FileInterceptor pattern)
- Create: contracts DTO for response only if needed; request is multipart fields
- Modify: `apps/web/src/app/components/grading-result-pdf-export.ts`
- Modify: export/email button components + `api-client.ts` + i18n
- Create: Mongo index ensure for email daily counter collection
- Test: ownership fail, magic fail, rate limit 429, missing verified email 422, Resend reject → 502

## Implementation Steps

1. Extract `renderGradingPdfToUint8Array`; download calls it then `save`.
2. Implement verified primary email helper; fail closed.
3. Implement `sendGradingReport` with attachments; rethrow errors; return/log message id.
4. Add multipart controller endpoint + ownership + magic + 8MB + Mongo cap.
5. Wire UI + toasts (success only on 2xx).
6. Unit/integration tests for F2/F3/F4/F5/F10 contracts.

## Todo

- [ ] PDF bytes helper
- [ ] Verified primary email + rethrowing send
- [ ] Multipart endpoint + ownership + Mongo cap
- [ ] UI + i18n + tests

## Success Criteria

- [ ] Owner receives openable PDF for own submission.
- [ ] Non-owner / guest / bad magic / oversize fail.
- [ ] 4th send same UTC day → 429.
- [ ] Resend failure does not show success toast.

## Risk Assessment

- Abuse self-mailer mitigated by ownership + daily cap + magic.
- Large Full Test PDFs — lower email capture scale before failing 8MB.
- Mongo counter preferred over non-exported Redis clients (F4).
