---
type: brainstorm-report
created: 2026-07-06 11:05
topic: tracking error analysis by IELTS criteria
status: approved
---

# Brainstorm: Tracking Error Analysis By IELTS Criteria

## Summary

User approved approach 2: change tracking error aggregation to use the existing grading criterion field, so `/tracking` error analysis is grouped into the 4 IELTS criteria instead of many free-form error categories.

Final direction: backend-first criterion aggregation. Avoid UI-only category guessing.

## Problem

`/tracking` tab `Phân tích lỗi` currently shows two sections:

- `Phân phối lỗi`
- `Danh mục lỗi`

Both are derived from the same `errorBreakdown` data. The data is grouped by free-form `errors.category`, so the UI can sprawl as more category labels appear.

This overlaps visually with `Theo tiêu chí`, but the meaning should differ:

- Error tab: where mistakes concentrate.
- Criteria tab: how band scores move by criterion.

## Scout Findings

| Area | Finding |
| --- | --- |
| Frontend | `apps/web/src/app/components/ErrorTracking.tsx` renders tabs and uses `trackingProgressQueryOptions()` |
| API | `apps/api/src/tracking/tracking-stats.service.ts` aggregates `errors.category` and `errors.count` |
| Contract | `packages/contracts/src/tracking-contracts.ts` exposes `errorBreakdown[]` and `criteriaProgress[]` |
| Grading contract | `packages/contracts/src/grading-contracts.ts` requires each error example to include `criterion` |
| Existing criterion keys | `taskResponse`, `coherenceCohesion`, `lexicalResource`, `grammaticalRange` |
| i18n | Common grading labels already exist for the 4 criteria |

## Evaluated Approaches

| Approach | Pros | Cons | Decision |
| --- | --- | --- | --- |
| UI-only grouping | Fast, minimal backend work | Requires guessing category-to-criterion mapping; easy to misclassify | Rejected |
| Backend criterion aggregation | Uses real model-produced criterion; stable 4 groups; aligns with scoring | Requires contract/API/UI update and recompute logic | Approved |
| Merge error and criteria tabs | Very compact | Mixes error count and band progress in one surface; heavier cognition | Not chosen now |

## Approved Solution

Change `/tracking/progress` to return an error analysis grouped by the 4 IELTS criteria.

Recommended shape:

```ts
criterionErrorBreakdown: Array<{
  criterion: "taskResponse" | "coherenceCohesion" | "lexicalResource" | "grammaticalRange";
  count: number;
  percentage: number;
  trend: "up" | "down" | "stable";
  topCategories: Array<{ category: string; count: number }>;
}>
```

UI direction:

- Rename `Phân tích lỗi` content to focus on `Lỗi theo tiêu chí`.
- Replace the two current cards with one compact 4-criterion surface.
- Keep `Theo tiêu chí` tab for band progress only.
- Use existing criterion labels/colors where possible.
- Preserve empty/loading/error states.

Copy distinction:

| Tab | Meaning |
| --- | --- |
| `Phân tích lỗi` | Error counts/trends by IELTS criterion |
| `Theo tiêu chí` | Band score progress by IELTS criterion |

## Implementation Considerations

Backend:

- Project `errors.examples.criterion` in `TrackingStatsService.recompute()`.
- Count example-level criterion occurrences, not only category-level totals.
- Preserve top free-form categories as drill-down metadata under each criterion.
- Decide fallback for legacy rows without `criterion`: either skip or place into an `uncategorized` internal bucket. UI should still show only 4 criteria unless legacy data materially matters.

Contract:

- Add criterion-specific breakdown shape to `tracking-contracts.ts`.
- Keep `errorBreakdown` temporarily if backward compatibility is useful, but frontend should switch to the new criterion field.

Frontend:

- Update `ErrorTracking.tsx` to render 4 grouped criterion cards or one bar/list layout.
- Remove duplicate pie/list rendering from the error tab.
- Update EN/VI `tracking.json` copy.
- Consider splitting `ErrorTracking.tsx` if edits increase complexity; file is already 273 lines.

Tests:

- Add backend unit coverage for criterion aggregation.
- Verify trend compares criterion counts across recent/prior submissions.
- Typecheck contracts/web/API.

## Acceptance Criteria

- `/tracking` error analysis displays exactly 4 IELTS criteria.
- `Phân phối lỗi` and `Danh mục lỗi` no longer appear as two separate sprawling sections.
- Error counts are derived from `errors.examples[].criterion`, not guessed from category text.
- `Theo tiêu chí` remains score progress by criterion and does not duplicate the error analysis.
- Existing users with no submissions still see empty state.
- Legacy results without criterion do not crash the tracking page.

## Scope Boundary

Out of scope for this round:

- New filters by date/task.
- New drill recommendation engine.
- Reworking saved submission details.
- Changing the grading prompt.
- Redesigning the whole dashboard.

## Next Steps

1. Create implementation plan for backend contract/API/UI update.
2. Implement with backend aggregation first.
3. Run focused backend tests and root typecheck.
4. Smoke-check `/tracking` UI.

## Unresolved Questions

None.
