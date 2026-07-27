# Verifier: Plan claims vs codebase

**Date:** 2026-07-25  
**Plan:** `plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email/plan.md`  
**Thoroughness:** medium

## Results

| # | Claim | Status | Evidence |
|---|-------|--------|----------|
| 1 | Grading loading overlay i18n keys exist | VERIFIED | `apps/web/src/i18n/locales/en/submission.json:29-30` (`gradingInProgress`, `gradingInProgressHint`); VI twin `apps/web/src/i18n/locales/vi/submission.json:29-30`; consumed `apps/web/src/app/components/grading-in-progress-overlay.tsx:36-37`. Also Full Test keys `apps/web/src/i18n/locales/vi/common.json:160-162`, CTA `309`. |
| 2 | `grading-rewrite.service.ts` + rewrite logic, token limits, expand-to-260 / collocation repair | VERIFIED | Service `apps/api/src/grading/grading-rewrite.service.ts:26-46` (orchestrates rewrite). Tokens `apps/api/src/grading/grading-rewrite-generation.ts:15` (`REWRITE_MAX_COMPLETION_TOKENS = 3000`). Expand-to-260 + repair `apps/api/src/grading/grading-rewrite-prompt-builder.ts:90-92`. Collocation selection prompt same file `:63`, `:90`. |
| 3 | `phoneticSchema` in packages/contracts or api | VERIFIED | `packages/contracts/src/phonetic-contracts.ts:17` |
| 4 | Client `renderGradingPdfToUint8Array` exists | FAILED | Symbol absent. Existing API is `renderAndDownloadGradingPdf` → `doc.save()` only: `apps/web/src/app/components/grading-result-pdf-export.ts:213-258`. Uint8Array helper is planned (phase 4), not shipped. |
| 5 | NotificationService / Resend grading or receipt email | VERIFIED | `apps/api/src/notification/notification.service.ts:10-21` (Resend); receipt `sendPaymentReceipt` `:38-53`. **No** `sendGradingReport` yet (plan add). |
| 6 | `terms.tsx` + `privacy.tsx` AI disclosure | VERIFIED | Terms AI: `apps/web/src/routes/terms.tsx:22-24`. Privacy AI + OpenAI: `apps/web/src/routes/privacy.tsx:30-31`, `:64-65`. |
| 7 | User settings schema location for preference fields | VERIFIED | `packages/contracts/src/user-settings-contracts.ts:3-7` (`targetBand`, `currentBand`, `onboardingCompleted`). `emailGradingPdf*` fields not present yet (phase 5). |
| 8 | AuthGuard / submission ownership on grading endpoints | VERIFIED | Guards: `apps/api/src/grading/grading.controller.ts:94`, `:122`, `:176`, `:231`. Ownership query: `apps/api/src/grading/grading-rewrite.service.ts:68`. Parallel pattern: `apps/api/src/shared-submissions/shared-submissions.service.ts:268-273` (`requireOwnedEssay`). |
| 9 | Default rewrite model `gpt-4o-mini` | VERIFIED | `apps/api/src/grading/grading-rewrite.service.ts:44` (`OPENAI_MODEL` default `'gpt-4o-mini'`). |
| 10 | FileInterceptor multipart already used in API | VERIFIED | `apps/api/src/grading/grading.controller.ts:124` (`FileInterceptor('file', …)` on `POST grading/from-file`). |

## Notes

- Claim 2: token/expand live in rewrite sibling modules, not inside `grading-rewrite.service.ts` body — still part of rewrite pipeline the plan cites.
- Claim 4 is the only hard fail: plan architecture assumes a helper that does not exist yet.
- Claim 5 “or” satisfied by receipt path; grading-report method is greenfield.

## Unresolved questions

None.
