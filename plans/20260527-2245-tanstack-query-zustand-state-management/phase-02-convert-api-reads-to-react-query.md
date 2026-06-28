# Phase 02 - Convert API Reads To React Query

## Context links

- Parent plan: [plan.md](plan.md)
- Research: [TanStack Query report](research/researcher-01-tanstack-query-report.md)
- Scout: [Current state usage](scout/scout-01-current-state-report.md)
- Files: `apps/web/src/app/api-client.ts`, `apps/web/src/app/components/question-selection.tsx`, `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`

## Overview

- Date: 2026-05-27
- Priority: P2
- Implementation status: Done
- Review status: Done
- Description: Replace manual API loading/error/cache code with typed `useQuery`.

## Key Insights

- Question list currently tracks `questions`, `total`, `loading`, and `error` manually.
- Writing guide currently uses `useRef(Map)` as manual cache.
- React Query can own request cancellation and cache reuse.
- `question-selection.tsx` and `writing-guide-panel.tsx` exceed 200 lines, so touch carefully and consider extraction.

## Requirements

- Add fetcher `signal?: AbortSignal` support.
- Add reusable query options with stable query keys.
- Preserve fallback question behavior when API fails.
- Preserve static guide fallback when guide API fails.
- Keep filters and pagination offset as local component state.

## Architecture

Create `server-state-query-options.ts` with:

- `writingQuestionsQueryOptions(params)`
- `writingGuideQueryOptions(questionId)`

Components call `useQuery` and derive display data from query state.

## Related code files

- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/components/question-selection.tsx`
- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Create: `apps/web/src/app/server-state-query-options.ts`
- Optional create: `apps/web/src/app/components/question-selection-state.ts`

## Implementation Steps

1. Update `fetchWritingQuestions(params, options?)` to pass `signal` into `fetch`.
2. Update `fetchWritingGuide(questionId, options?)` to pass `signal`.
3. Create query keys:
   - `["writing-questions", params]`
   - `["writing-guide", questionId]`
4. Set question list staleTime around 5 minutes.
5. Set writing guide staleTime around 30 minutes.
6. Replace `loadQuestions` effect in `QuestionSelection` with `useQuery`.
7. Replace guide `useEffect` and `cacheRef` in `WritingGuidePanel` with `useQuery`.
8. Confirm custom question id does not call writing-guide API when invalid.

## Todo list

- [x] Add abort support to fetchers.
- [x] Create query options module.
- [x] Migrate question list read.
- [x] Migrate writing guide read.
- [x] Preserve existing fallback UI.

## Success Criteria

- Loading, error, fallback, empty state still work.
- Questions change when task/type/page changes.
- Writing guide cache is handled by React Query, not `Map`.
- No API response copied into Zustand.

## Risk Assessment

- Query key object instability can cause extra refetches. Use compact plain params.
- Existing fallback data may hide API failures. Keep visible error message.

## Security Considerations

- Do not print prompts or guide response body in console.
- Query cache remains memory-only.

## Next steps

- Completed; next phase converted grading submit to mutation.
