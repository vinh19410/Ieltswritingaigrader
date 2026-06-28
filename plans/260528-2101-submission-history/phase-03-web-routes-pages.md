---
phase: 3
title: "Web Routes & Pages"
status: pending
priority: P1
effort: "4h"
dependencies: [1, 2]
---

# Phase 3: Web Routes & Pages

## Overview

Add web routes for global submission history list and individual submission detail view. Includes API client functions, TanStack Query options, and page components.

## Requirements

- Functional: `/submissions` (paginated list), `/submissions/$submissionId` (full detail)
- Non-functional: loading states, error handling, responsive layout, reuse existing GradingResults component

## Architecture

- Routes under `_app/` layout group (authenticated, sidebar shell)
- TanStack Query for data fetching with pagination
- Reuse `GradingResults` component for detail view — API returns data in same shape as `GradingResult` (`Omit<GradingResponse, "essay">`), pass directly
- Empty state: friendly CTA with link to /questions
<!-- Updated: Validation Session 1 - confirmed GradingResults data shape compatibility, empty state design -->

## Related Code Files

- Create: `apps/web/src/routes/_app/submissions.tsx`
- Create: `apps/web/src/routes/_app/submissions.$submissionId.tsx`
- Create: `apps/web/src/app/components/submission-history-list.tsx`
- Create: `apps/web/src/app/components/submission-detail-view.tsx`
- Modify: `apps/web/src/app/api-client.ts` (add fetch functions)
- Modify: `apps/web/src/app/server-state-query-options.ts` (add query options)

## Implementation Steps

1. **API client** — add to `api-client.ts`:
   ```ts
   export async function fetchSubmissions(params: { page?: number; limit?: number }, options?: FetchOptions)
   export async function fetchQuestionSubmissions(questionId: string, params: { page?: number; limit?: number }, options?: FetchOptions)
   export async function fetchSubmissionDetail(id: string, options?: FetchOptions)
   ```
   All include auth headers via `getAuthHeaders()`.

2. **Query options** — add to `server-state-query-options.ts`:
   ```ts
   export function submissionsQueryOptions(page: number, limit: number)
   export function questionSubmissionsQueryOptions(questionId: string, page: number, limit: number)
   export function submissionDetailQueryOptions(id: string)
   ```

3. **SubmissionHistoryList component** — `apps/web/src/app/components/submission-history-list.tsx`:
   - Paginated card/table layout
   - Each item shows: date, question snippet, task badge, overall band, sub-scores
   - Click navigates to `/submissions/$submissionId`
   - Pagination controls (prev/next + page indicator)

4. **SubmissionDetailView component** — `apps/web/src/app/components/submission-detail-view.tsx`:
   - Shows full essay content in a readable format
   - Renders grading scores via existing `GradingResults` component
   - Back button to return to list

5. **Route: `/submissions`** — `apps/web/src/routes/_app/submissions.tsx`:
   - Uses `useSuspenseQuery` with `submissionsQueryOptions`
   - Search params for page number
   - Renders `SubmissionHistoryList`
   - Empty state: "No essays yet — start practicing!" with CTA button to `/questions`

6. **Route: `/submissions/$submissionId`** — `apps/web/src/routes/_app/submissions.$submissionId.tsx`:
   - Uses `useSuspenseQuery` with `submissionDetailQueryOptions`
   - Renders `SubmissionDetailView`
   - Pending/error components

7. Run `pnpm run typecheck` and verify routes render correctly

## Success Criteria

- [ ] `/submissions` shows paginated list of past submissions
- [ ] Clicking a submission navigates to detail view
- [ ] Detail view shows full essay + all grading feedback
- [ ] Pagination works (next/prev, page indicator)
- [ ] Loading and error states handled
- [ ] Responsive layout (mobile + desktop)
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- GradingResults prop compatibility: VERIFIED — API detail endpoint returns `Omit<GradingResponse, "essay">` which matches `GradingResult` type. No refactoring needed.
