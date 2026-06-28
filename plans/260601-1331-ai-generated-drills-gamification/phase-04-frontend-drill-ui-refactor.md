---
phase: 4
title: "Frontend Drill UI Refactor"
status: pending
priority: P1
effort: "8h"
dependencies: [2, 3]
---

# Phase 4: Frontend Drill UI Refactor

## Overview

Replace hardcoded DrillExercises component with API-connected UI supporting all 4 exercise types. Wire grading results → drill generation → drill practice flow.

## Requirements

- Functional: Fetch drills from API, render 3 exercise types (MCQ, fill-blank, error correction), submit answers, show feedback, navigate from grading results
- Non-functional: Loading states, error handling, responsive design, keyboard accessible

## Architecture

```
GradingResults → "Practice Drills" button → triggers POST /drills/generate
                                          → navigates to /drills?category=X
Drills page → GET /drills (filtered) → render exercise → POST answer → show result → next
```

TanStack Query for data fetching. Zustand not needed (drill state is server-owned).

## Related Code Files

- Modify: `apps/web/src/app/components/DrillExercises.tsx` (complete rewrite)
- Create: `apps/web/src/app/components/drill-exercise-mcq.tsx`
- Create: `apps/web/src/app/components/drill-exercise-fill-blank.tsx`
- Create: `apps/web/src/app/components/drill-exercise-error-correction.tsx`
- Create: `apps/web/src/app/components/drill-session-summary.tsx`
- Create: `apps/web/src/app/hooks/use-drill-queries.ts`
- Modify: `apps/web/src/app/components/GradingResults.tsx` (wire generate + navigate)
- Modify: `apps/web/src/app/components/ErrorTracking.tsx` (wire "Start Drill" link)
- Modify: `apps/web/src/routes/_app/drills.tsx` (add search params)

## Implementation Steps

1. Create `apps/web/src/app/hooks/use-drill-queries.ts`:
   - `useGenerateDrills()` — mutation calling `POST /drills/generate`
   - `useDrills(filters)` — query calling `GET /drills`
   - `useSubmitDrillAnswer()` — mutation calling `POST /drills/:id/answer`
   - `useDrillStats()` — query calling `GET /drills/stats`
   - `useReviewQueue(limit)` — query calling `GET /drills/review-queue`

2. Create exercise type components (each <100 lines):
   - `drill-exercise-mcq.tsx`: Radio group with 4 options, submit button
   - `drill-exercise-fill-blank.tsx`: Text input in sentence context
   - `drill-exercise-error-correction.tsx`: Highlighted sentence + text input for correction

3. Create `drill-session-summary.tsx`:
   - Shows score, XP earned, streak status, newly earned badges
   - "Continue" and "Back to Questions" buttons

4. Rewrite `DrillExercises.tsx`:
   - Accept `category` search param for filtering
   - Fetch drills via `useDrills` or `useReviewQueue`
   - Render appropriate exercise component based on `question.type`
   - On answer submit: call mutation, show feedback (correct/incorrect + explanation)
   - Track session score locally
   - After all questions: show session summary

5. Wire `GradingResults.tsx`:
   - "View Practice Drills" button → call `useGenerateDrills` with `result.errors`
   - On success → navigate to `/drills?category=<top-error-category>`

6. Wire `ErrorTracking.tsx`:
   - "Start Drill →" link → navigate to `/drills?category=<category-name>`

## Success Criteria

- [ ] All 3 exercise types render correctly
- [ ] Answers submitted and feedback displayed
- [ ] Navigation from GradingResults triggers drill generation
- [ ] Category filter works via URL search params
- [ ] Loading/error states handled
- [ ] Responsive on mobile
- [ ] Keyboard navigation works for all exercise types

## Risk Assessment

- Large component risk: split into 3 sub-components keeps each under 100 lines
- Auto-generation after grading is fire-and-forget — drills may not be ready immediately. Mitigation: show "Generating drills..." state, poll or refetch after short delay
