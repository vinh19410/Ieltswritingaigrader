---
phase: 5
title: "Frontend Wire ErrorTracking"
status: pending
priority: P1
effort: "2h"
dependencies: [3, 4]
---

# Phase 5: Frontend Wire ErrorTracking

## Overview

Replace all hardcoded data in `ErrorTracking.tsx` with real data from API. Use `useQuery` (not useSuspenseQuery — no Suspense infrastructure exists in this project). Keep the same UI structure.

## Related Code Files

- Modify: `apps/web/src/app/components/ErrorTracking.tsx`
- Modify: `apps/web/src/routes/_app/tracking.tsx`
- Modify: `apps/web/src/routes/_app/submit.$questionId.tsx` (add query invalidation after grading)

## Implementation Steps

1. Refactor `ErrorTracking.tsx`:
   - Remove all hardcoded data constants
   - Use `useQuery(trackingProgressQueryOptions())` — NOT useSuspenseQuery (project has no Suspense boundaries)
   - Handle loading state: show skeleton/spinner when `isLoading`
   - Handle error state: show error message
   - Map response data to existing UI:

   **Overview cards:**
   - "Overall Progress" → `data.overallBand` + `data.bandImprovement`
   - "Errors Fixed" → `data.totalErrors` + `data.errorReduction` (show as percentage, handle negative values with "increased by X%" messaging)
   - "Target Band" → `data.targetBand` + `data.targetProgress`

   **Error Breakdown tab:**
   - Pie chart: `data.errorBreakdown.map(e => ({ name: e.category, value: e.count }))`
   - Category list: map errorBreakdown with `trend` field for up/down/stable arrows (data now includes trend)

   **Band Progress tab:**
   - Line chart: `data.bandHistory.map(h => ({ essay: formatDate(h.date), band: h.band }))`

   **By Criteria tab:**
   - Transform `data.criteriaProgress` to Recharts flat-row format:
     ```ts
     // Pivot from criteria-first to submission-first for Recharts BarChart
     const criteriaChartData = data.criteriaProgress.map(c => {
       const row: Record<string, any> = { name: c.name };
       c.submissions.forEach((s, i) => { row[`essay${i + 1}`] = s.band; });
       return row;
     });
     ```
   - Render with dynamic Bar components based on number of submissions available

2. Update "Next Steps" card:
   - Find highest-count error category from `data.errorBreakdown[0]`
   - Display dynamic recommendation based on top error + its trend

3. Update header badge: `${data.totalSubmissions} Essays Analyzed`

4. **Invalidate tracking query after grading completes:**
   - In `submit.$questionId.tsx`, after `submitForGrading` mutation succeeds:
     ```ts
     queryClient.invalidateQueries({ queryKey: ['tracking', 'progress'] })
     ```
   - This ensures tracking page shows fresh data after a new grading

<!-- Red Team: useQuery instead of useSuspenseQuery, added Recharts data transformation, added query invalidation, added trend arrows, handle negative errorReduction -->

## Success Criteria

- [ ] No hardcoded data remains in ErrorTracking.tsx
- [ ] Charts render correctly with real data
- [ ] Loading state shows skeleton while fetching (useQuery isLoading)
- [ ] Error trend arrows (up/down/stable) display correctly per category
- [ ] By Criteria chart correctly pivots data for Recharts BarChart format
- [ ] After grading an essay, navigating to tracking shows updated data
- [ ] Negative errorReduction displays as "increased by X%" (not confusing UX)
