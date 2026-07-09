---
status: pending
created: 2026-07-07
branch: develop
brainstorm: plans/reports/brainstorm-260707-1543-grading-feedback-improvements-report.md
blockedBy: [260708-2033-grading-ux-device-guard-rewrite-score]
---

# Grading Feedback Improvements

> Superseded for overlapping work by `260708-2033-grading-ux-device-guard-rewrite-score`.

Implement 5 IELTS teacher feedback points: error deduplication, per-criterion diversity, instructor-style guidance, rewrite upgraded band scores + word count, and criteria bar color coding.

## Phases

- [Phase 1](phase-01-contracts.md) — Update contracts (backward-compat)
- [Phase 2](phase-02-api-prompts.md) — Update API prompts
- [Phase 3](phase-03-frontend.md) — Update frontend components

## Acceptance Criteria

- No duplicate error text spans appear across criteria in same grading result
- Each criterion shows errors spanning ≥3 distinct sub-element types
- Each inline error item shows `instructorGuidance` (amber/italic) and `ieltsSuggestion` (green) when present
- Rewrite card shows 2×2 `upgradedBands` grid + word count above essay text
- Criteria bar rows have criterion-identity left-border (blue/purple/amber/red); score badge keeps green/amber/red

## Files Modified

| File | Change |
|---|---|
| `packages/contracts/src/grading-contracts.ts` | Add optional `instructorGuidance`, `ieltsSuggestion` to error example; add optional `upgradedBands`, `wordCount` to rewrite response |
| `apps/api/src/grading/grading-prompt-builder.ts` | Add dedup + diversity rules; add new error fields to JSON schema |
| `apps/api/src/grading/grading-rewrite-prompt-builder.ts` | Add `upgradedBands` + `wordCount` to JSON schema |
| `apps/web/src/app/components/grading-results-inline-errors-section.tsx` | Render `instructorGuidance` + `ieltsSuggestion` in `InlineErrorItem` |
| `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` | Render `upgradedBands` 2×2 grid + word count above essay |
| `apps/web/src/app/components/grading-sub-criteria-grid.tsx` | Replace score-based bg with criterion-identity left-border |

## Constraints

- All new contract fields are optional — cached results render fine without them
- Criterion colors sourced from existing `CRITERION_STYLES` in `grading-inline-error-criterion-styles.tsx`
- No new files needed
