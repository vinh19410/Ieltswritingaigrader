---
phase: 1
title: "Contract And Backend Aggregation"
status: completed
priority: P1
dependencies: []
effort: "2-3h"
---

# Phase 1: Contract And Backend Aggregation

## Overview

Add a criterion-level tracking error breakdown to the shared contract and compute it from persisted grading results. This phase creates the real data source for the simplified `/tracking` error tab.

## Context Links

- Brainstorm: `plans/reports/brainstorm-260706-1105-tracking-error-criteria-aggregation-report.md`
- Existing tracking plan: `plans/260601-1629-tracking-page-real-data/plan.md`
- Completed criterion source plan: `plans/260704-1706-inline-errors-criterion-color-navigation/plan.md`

## Requirements

- Functional: `GET /tracking/progress` returns criterion-level error breakdown for exactly 4 IELTS criteria.
- Functional: counts derive from `grading_results.errors[].examples[].criterion`.
- Functional: preserve existing top-level stats, band history, and criteria progress behavior.
- Functional: legacy rows without `criterion` do not crash recompute.
- Non-functional: no new collection, service, or external dependency.
- Non-functional: no grading prompt change.

## Architecture

Extend `TrackingProgressResponse` with a new field:

```ts
criterionErrorBreakdown: Array<{
  criterion: "taskResponse" | "coherenceCohesion" | "lexicalResource" | "grammaticalRange";
  count: number;
  percentage: number;
  trend: "up" | "down" | "stable";
  topCategories: Array<{ category: string; count: number }>;
}>;
```

Aggregation rule:

1. Iterate each grading result.
2. Iterate each `errors[]` category.
3. Iterate each `examples[]`.
4. If `example.criterion` is canonical, increment that criterion by 1 and increment that criterion/category pair by 1.
5. Ignore missing/invalid criterion for criterion display. Do not guess.
6. Compute percentages from the sum of canonical criterion-example counts.
7. Compute trend by comparing canonical criterion counts in last 3 submissions vs prior 3.

Keep existing `errorBreakdown` temporarily if lower-risk for compatibility. Frontend should migrate to `criterionErrorBreakdown`.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/tracking-contracts.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/tracking/tracking-stats.service.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/tracking/tracking-stats.service.test.ts`

## Implementation Steps

1. Add a tracking criterion enum or reuse the shared grading criterion type shape carefully. Avoid importing web-only helpers.
2. Add `criterionErrorBreakdownItemSchema` and `criterionErrorBreakdown` to `trackingProgressResponseSchema`.
3. Update `TrackingStatsService.recompute()` Mongo projection to include `errors.examples.criterion`.
4. Add small private helpers in `TrackingStatsService`:
   - canonical criterion order
   - criterion count initialization
   - criterion trend computation
   - top category extraction per criterion
5. Store `criterionErrorBreakdown` in `user_progress_stats` during recompute.
6. Return `criterionErrorBreakdown` from `getProgress()`, defaulting to 4 zero-count criteria when missing.
7. Add focused unit tests:
   - counts multiple examples under the correct criteria
   - does not guess missing criterion
   - trend compares last 3 vs prior 3 by criterion
   - empty/no-doc path returns 4 criteria with zero counts

## Success Criteria

- [ ] Shared tracking schema exposes `criterionErrorBreakdown`.
- [ ] Backend recompute persists and returns criterion-level breakdown.
- [ ] Existing `errorBreakdown`, `bandHistory`, and `criteriaProgress` remain compatible unless intentionally removed in a later phase.
- [ ] Legacy rows missing `criterion` are ignored for criterion counts and do not throw.
- [ ] `apps/api/src/tracking/tracking-stats.service.test.ts` covers aggregation and trend behavior.

## Risk Assessment

| Risk | Mitigation |
| --- | --- |
| Double-counting category `count` and examples | Count criterion breakdown by examples only; keep total/category semantics separate. |
| Old `user_progress_stats` docs lack new field | `getProgress()` must default the new field and recompute if needed later. |
| Percentage totals confusing when legacy errors skipped | Base percentages on canonical criterion counts, not totalErrors. |
| Contract churn affects web build | Keep addition backward-compatible; do not remove `errorBreakdown` in this plan unless implementation proves no callers remain. |

## Security Considerations

- `GET /tracking/progress` remains auth-scoped through existing `AuthGuard` and `@UserId()`.
- Do not expose essay text, raw examples, prompts, or private grading details in tracking response.
