# Phase 4 Implementation Report

## Executed Phase
- Phase: phase-04-pdf-email-via-resend
- Plan: plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email
- Status: completed

## Files Modified
Backend:
- `apps/api/src/notification/notification.service.ts` — `getVerifiedPrimaryEmail` (fail-closed) + `sendGradingReport` (rethrows, logs Resend message id)
- `apps/api/src/notification/email-templates.ts` — new `gradingReportEmailTemplate`
- `apps/api/src/notification/notification.service.test.ts` (new, 7 tests)
- `apps/api/src/grading/grading-email.service.ts` (new) — ownership, `%PDF-` magic, 8MB cap, Mongo `{userId, dateKey}` unique 3/day counter → 429 + `Retry-After`, delegates to `NotificationService`
- `apps/api/src/grading/grading-email.service.test.ts` (new)
- `apps/api/src/grading/grading.controller.ts` — `POST /grading/email-pdf` multipart route (FileInterceptor, AuthGuard), sets `Retry-After` header on rate-limit
- `apps/api/src/grading/grading.controller.test.ts` — added `GradingController email-pdf endpoint` suite (6 tests)
- `apps/api/src/grading/grading.module.ts` — wired `GradingEmailService` + `NotificationModule`
- `packages/contracts/src/grading-email-contracts.ts` (new, response-only DTO) + exported from `packages/contracts/src/index.ts`

Frontend:
- `apps/web/src/app/components/grading-result-pdf-export.ts` — extracted `renderGradingPdfToUint8Array` (shared by download + email); `renderAndDownloadGradingPdf` now composes it
- `apps/web/test/grading-result-pdf-export-render.test.ts` — added coverage for the extracted function
- `apps/web/src/app/components/grading-result-pdf-export-translations.ts` (new) — shared translation→document/label builders for export and email buttons
- `apps/web/src/app/components/grading-result-export-button.tsx` — refactored to use shared translation helpers
- `apps/web/src/app/components/grading-result-email-button.tsx` (new) — "Email PDF" button, owner-only, toasts only on 2xx, maps 422/429/502 to specific i18n error keys
- `apps/web/src/app/components/GradingResults.tsx`, `apps/web/src/app/components/full-test-results.tsx` — mounted the email button beside export
- `apps/web/src/app/api-client.ts` — `emailGradingPdf()` (multipart FormData) + `GradingEmailError` (status/code/retryAfterSeconds)
- `apps/web/src/i18n/locales/{en,vi}/common.json` — `grading.emailPdf.*` strings

## Tasks Completed
- [x] Extract PDF-bytes helper shared by download and email
- [x] Verified primary Clerk email helper, fails closed (null on unverified/missing/API error)
- [x] `sendGradingReport` awaits Resend, rethrows on failure or missing message id, logs message id on success
- [x] Multipart endpoint: AuthGuard → ownership → `%PDF-` magic → 8MB → Mongo daily cap (429 + `Retry-After`) → verified email (422 if none) → Resend (502 on failure)
- [x] UI: Email PDF button + loading/success/error toasts, success toast only on 2xx
- [x] Tests for ownership, magic, rate limit (allow 3, reject 4th, per-user scoping), email send, Resend failure

## Tests Status
- Type check (API): pass
- Type check (Web): pass — fixed two carry-over TS errors (`Blob` from `Uint8Array` in `api-client.ts`; `submissionId` access without narrowing `FullTestDisplayResult` in `grading-result-email-button.tsx`)
- Unit tests (API): pass — 270/270 (incl. new `NotificationService`, `GradingEmailService`, `GradingController email-pdf endpoint` suites)
- Unit tests (Web): pass — 128/128
- Build (API): pass (`nest build`)
- Build (Web): pass (`vite build`)

## Issues Encountered
Two lingering TS errors from the prior session were resolved this turn:
1. `Blob([pdfBytes])` — `Uint8Array<ArrayBufferLike>` isn't a `BlobPart` under the project's TS lib target; fixed by wrapping in `new Uint8Array(pdfBytes)` before constructing the `Blob`.
2. `grading-result-email-button.tsx` accessed `.submissionId` on the `FullTestDisplayResult` union (which includes `FullTestNoResponseDisplayResult`, lacking that field) without narrowing; fixed with a small `submissionIdOfFullTestResult` helper using the existing `isGradedFullTestResult` guard.

No file-ownership conflicts. No changes to `phonetic-contracts.ts`, `user-settings-contracts.ts`, `terms.tsx`/`privacy.tsx`, or rewrite prompt builder beyond Phase 3 scope.

## Next Steps
Phase 4 is complete and unblocks Phase 5 (auto-email opt-in). No unresolved questions.
