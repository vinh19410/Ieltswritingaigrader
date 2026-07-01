---
Date: 2026-07-01 15:22
Severity: Medium
Component: grading response contract + result rendering
Status: Resolved
---

# Enriched Grading Feedback

## Context

Ran `/ck:cook` for the enriched grading-response work and landed only the unblocked phases. Phase 2 stayed blocked behind the older prompt-builder/token-cap work in `plans/260630-1429-grading-calibration-improvement/plan.md`, so the session split into a clean partial ship plus one known dependency. That was annoying, but it was the correct cut.

## What Changed

- Added optional grading response fields: per-criterion `subCriteria` and top-level `paragraphFeedback`.
- Added new web renderers: `grading-sub-criteria-grid.tsx` and `grading-paragraph-feedback-section.tsx`.
- Wired both into grading results so enriched feedback now shows in UI.
- Fixed the persistence gap reviewer caught: `GradingService` now stores optional `paragraphFeedback`, and `SubmissionsService.findOne()` replays it in saved submission detail.
- Added regression coverage in `grading.service.spec.ts` and `grading-result-persistence.spec.ts`.

## Decisions

- Kept the new fields optional. Backward compatibility mattered more than forcing every grading response to expand at once.
- Reused the existing grading result flow instead of adding a parallel payload shape. Less surface area, fewer failure modes.
- Blocked work stayed blocked. I did not paper over the prompt-builder dependency just to make the plan look complete.

## Verification

- `pnpm --filter @writebuddy/api test:grading` passed, 25 tests.
- `pnpm typecheck` passed.
- `pnpm run check` passed.
- `git diff --check` passed.
- Browser route visual check was auth/in-memory gated, so I verified via server-render smoke that the collapsed enriched sections render the expected labels.

## Next

- Unblock the Phase 2 prompt-builder/token-cap work before trying to extend the grading contract again.
- Watch for contract drift between grading persistence and submission replay; that is where the first bug landed.

Unresolved questions:
None
