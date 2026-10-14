# Code Review — Issue #272: Admin question image thumbnails

- **Date:** 2026-10-14
- **Branch:** `feat/272-admin-question-image-thumbnails`
- **Plan:** `plans/261014-1255-admin-question-image-thumbnails/plan.md`
- **Verdict:** Approved (`0 Critical / 0 Important / 0 Minor`)

## Spec Compliance
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | `/admin/questions` image column with ~64×48 lazy-loaded thumbnail, muted dash when absent, `ImageOff` fallback on error | PASS | `apps/web/src/app/components/admin-question-image-thumbnail.tsx:16-64`, `apps/web/src/app/components/admin-questions-table.tsx:88,108-110` |
| 2 | Clicking thumbnail opens `ZoomableImageDialog` without triggering row actions/selection | PASS | `apps/web/src/app/components/admin-question-image-thumbnail.tsx:38-41,57-62` |
| 3 | Edit form preview clickable to zoom (`displayUrl` with `?v=`) + `"Mở ảnh trong tab mới"` link on failure | PASS | `apps/web/src/app/components/admin-question-form-fields.tsx:205-241` |
| 4 | Diagnose reported edit-form preview breakage and fix root causes | PASS | `plans/261014-1255-admin-question-image-thumbnails/phase-02-edit-form-preview-zoom-and-fallback.md:31-35`, `apps/web/src/app/components/admin-question-form.tsx:169,216-218,265` |
| 5 | `GET /admin/users/:userId/submissions/:submissionId` returns optional `questionImageUrl` from `writing_questions`; learner endpoint unchanged | PASS | `packages/contracts/src/submission-history-contracts.ts:46`, `apps/api/src/admin/admin-users.service.ts:144-160` |
| 6 | Admin submission detail passes `questionImageUrl` to `GradingResults` | PASS | `apps/web/src/app/components/admin-submission-detail-view.tsx:31` |
| 7 | Tests, typecheck, and build pass | PASS | `pnpm test`, `pnpm run typecheck`, `pnpm run check` (8/8 tasks pass) |

## Findings
- **Critical:** 0
- **Important:** 0
- **Minor:** 0

## Unresolved Questions
- None
