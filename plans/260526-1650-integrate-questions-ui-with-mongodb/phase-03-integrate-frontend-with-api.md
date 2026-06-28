---
phase: 3
title: Integrate frontend with API
status: completed
priority: P1
effort: 2h
dependencies:
  - 1
  - 2
---

# Phase 3: Integrate frontend with API

## Overview

Replace the hardcoded `WRITING_QUESTIONS` array with data fetched from `GET /writing-questions` API. Use TanStack Router loader or React Query for data fetching.

## Requirements

- Functional: /questions page loads questions from API on mount, shows loading state, handles errors
- Non-functional: Smooth UX with skeleton loading, no flash of empty content

## Architecture

```
/questions route loader → fetch GET /writing-questions?task=task1
  → populate question list
  → user clicks tab → fetch with different task param (or filter client-side)
```

Decision: Since all data is Task 1 only (317 records), fetch all at once and filter client-side by type. Add server-side filtering later when Task 2 data exists.

## Related Code Files

- Modify: `apps/web/src/routes/questions.tsx` (add route loader or useEffect)
- Modify: `apps/web/src/app/components/question-selection.tsx` (accept dynamic data, show loading/error)
- Create: `apps/web/src/app/api-client.ts` (thin fetch wrapper for API base URL)
- Modify: `apps/web/src/app/components/writing-questions.ts` (keep static Task 2 as fallback)

## Implementation Steps

1. Create `apps/web/src/app/api-client.ts`:
   - Export `API_BASE_URL` (default `http://localhost:9001`)
   - Export `fetchWritingQuestions(params?)` function
2. Update `apps/web/src/routes/questions.tsx`:
   - Add TanStack Router `loader` to prefetch questions, OR use `useEffect` + state
   - Pass fetched questions to `QuestionSelection`
3. Update `apps/web/src/app/components/question-selection.tsx`:
   - Accept `questions` prop (or fetch internally)
   - Show skeleton cards while loading
   - Derive `taskLabel` and `typeLabel` from `task` and `type` using `TYPE_LABEL_MAP`
   - For Task 2 tab: use static `TASK_2_QUESTIONS` until API has Task 2 data
4. Update question card to show `imageUrl` as thumbnail when available
5. Keep static `TASK_2_QUESTIONS` in `writing-questions.ts` as fallback

## Success Criteria

- [ ] /questions page loads and displays crawled questions from API
- [ ] Task 1 tab shows questions from MongoDB
- [ ] Task 2 tab shows static fallback questions
- [ ] Loading state visible during fetch
- [ ] Error state shown if API unreachable
- [ ] Question cards show image thumbnail when `imageUrl` present
