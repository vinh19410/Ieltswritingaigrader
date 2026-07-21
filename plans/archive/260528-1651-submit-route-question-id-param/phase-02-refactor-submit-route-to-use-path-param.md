---
phase: 2
title: "Refactor submit route to use path param"
status: pending
priority: P2
effort: "1h"
dependencies: [1]
---

# Phase 2: Refactor submit route to use path param

## Overview

Change the TanStack Router file-based route from `/_app/submit.tsx` to `/_app/submit.$questionId.tsx`. The route fetches question data via the new API endpoint on mount, using Zustand state as optimistic cache to avoid a loading flash when navigating from `/questions`.

## Requirements

- Functional: `/submit/<questionId>` loads question from API; `/submit/custom` allows free-form question entry.
- Non-functional: No loading flash when navigating from questions page (use Zustand cache). Graceful redirect to `/questions` if question not found.

## Architecture

- Route path: `/submit/$questionId`
- `questionId === "custom"` → no API fetch, show empty form for manual question entry.
- `questionId !== "custom"` → fetch question via TanStack Query; use Zustand `selectedQuestion` as `initialData` if IDs match.

## Related Code Files

- Delete: `apps/web/src/routes/_app/submit.tsx`
- Create: `apps/web/src/routes/_app/submit.$questionId.tsx`
- Modify: `apps/web/src/app/api-client.ts` (add `fetchWritingQuestion`)
- Modify: `apps/web/src/app/server-state-query-options.ts` (add `writingQuestionQueryOptions`)

## Implementation Steps

1. Add `fetchWritingQuestion(id: string)` to `api-client.ts` — `GET /writing-questions/:id`.
2. Add `writingQuestionQueryOptions(id: string)` to `server-state-query-options.ts`.
3. Create `apps/web/src/routes/_app/submit.$questionId.tsx`:
   - Extract `questionId` from route params.
   - If `questionId === "custom"`: render `EssaySubmission` with `selectedQuestion={null}`.
   - Otherwise: use `useSuspenseQuery(writingQuestionQueryOptions(questionId))` with `initialData` from Zustand if matching.
   - On 404 error → redirect to `/questions` with toast.
   - Auth guard same as current.
4. Delete old `submit.tsx`.
5. Run `pnpm --filter @ielts-writing-ai-grader/web dev` to regenerate route tree.

## Success Criteria

- [ ] `/submit/<valid-question-id>` loads question and renders form
- [ ] Page reload on `/submit/<id>` still shows the question (no data loss)
- [ ] `/submit/custom` shows empty form for manual entry
- [ ] `/submit/<invalid-id>` redirects to `/questions` with error toast
- [ ] Navigation from `/questions` has no loading flash
