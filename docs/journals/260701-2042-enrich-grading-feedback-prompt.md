---
Date: 2026-07-01 20:42
Severity: Medium
Component: grading prompt
Status: Completed
---

# Enrich Grading Feedback Prompt

## Context

The schema and UI already supported `subCriteria` and `paragraphFeedback`, but
the grading prompt did not fully require those fields or enough evidence-rich
feedback.

## What Changed

- Added task-specific `subCriteria` prompt examples for Task 1 and Task 2.
- Changed strengths, weaknesses, and suggestions from `exactly 2` to
  `at least 2`, no upper cap.
- Required strengths and weaknesses to include verbatim essay quotes.
- Added `paragraphFeedback` instructions for quote, Vietnamese comment, and
  English rewrite using only schema-supported paragraph labels.
- Aligned grading eval completion cap to 8000 because evals reuse the enriched
  production prompt.

## Verification

- `pnpm exec tsx --test src/grading/grading.service.spec.ts`: 21 pass.
- `pnpm exec tsx --test src/grading/grading-result-persistence.spec.ts`: 1 pass.
- `pnpm --filter @writebuddy/api test:grading`: 27 pass.
- `pnpm --filter @writebuddy/api test:grading-evals`: 16 pass.
- `pnpm --filter @writebuddy/api typecheck`: pass.
- `pnpm --filter @writebuddy/api build`: pass.
- `git diff --check`: pass.

## Decisions

- Kept schema optionality unchanged so partial model responses still parse.
- Did not revert pre-existing `grading.service.ts` token change; current plan
  already treats production grading cap 8000 as accepted.
- No evergreen docs update needed; docs already describe enriched grading
  feedback at the right level.

## Next

- Include new untracked eval test file when landing the change.
- Live AI sample can still verify real model adherence to enriched fields.

Unresolved questions:
- None.
