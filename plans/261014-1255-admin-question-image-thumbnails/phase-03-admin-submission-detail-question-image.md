---
phase: 3
title: "Admin submission detail question image"
status: completed
priority: P2
effort: "1h"
dependencies: []
---

# Phase 3: Admin submission detail question image

## Goal
`/admin/users/$userId/submissions/$submissionId` shows the question image when the essay references a question that has one.

## Files to Create / Modify
- Modify: `packages/contracts/src/submission-history-contracts.ts`
- Modify: `apps/api/src/admin/admin-users.service.ts`
- Modify: `apps/api/src/admin/admin-users.service.test.ts`
- Modify: `apps/web/src/app/components/admin-submission-detail-view.tsx`

## Tasks & Steps
1. Contract: add `questionImageUrl: z.string().nullable().optional()` to `submissionDetailSchema`. Optional keeps the learner endpoint (`getSubmissionForUser` in `apps/api/src/submissions/submission-query-helpers.ts`) valid without touching it.
2. API `AdminUsersService.getSubmission`:
   - `const detail = await getSubmissionForUser(this.db, userId, submissionId);`
   - If `detail.essay.questionId` is a valid `ObjectId`, `findOne({ _id }, { projection: { imageUrl: 1 } })` on `writing_questions` (match the collection name used in `admin-writing-questions.service.ts`).
   - Return `{ ...detail, questionImageUrl: typeof q?.imageUrl === 'string' && q.imageUrl ? q.imageUrl : null }`.
   - No `questionId` (custom/legacy essays — all 21 essays in `dump/` lack it) → `questionImageUrl: null`, no extra query.
3. Tests in `admin-users.service.test.ts` (`listSubmissions / getSubmission` block; extend the fake db with a `writing_questions` collection):
   - essay with `questionId` → question has `imageUrl` → returned;
   - essay with `questionId` → question missing → `null`;
   - essay with non-ObjectId `questionId` (e.g. `"custom"`) → `null` without querying `writing_questions`;
   - essay without `questionId` → `null`.
   <!-- Updated: Red Team Session 1 - test non-ObjectId questionId and build contracts before verification -->
4. Web: in `AdminSubmissionDetailView` pass `imageUrl: submission.questionImageUrl ?? undefined` in the `question` prop. `QuestionSummarySection` (`grading-results-feedback-sections.tsx`) already renders `question.imageUrl`; no change there.

## Verification
- `pnpm --filter @writebuddy/contracts build`
- `pnpm --filter @writebuddy/api test`
- `pnpm run typecheck`
