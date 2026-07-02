---
Date: 2026-07-02 13:59
Severity: Low
Component: grading prompt
Status: Completed
---

# Enriched Grading Response Plan Completion

## Context

The enriched grading plan was almost complete, but Phase 2 still had prompt
precision gaps and pending live verification.

## What Changed

- Added a literal `=== SUB-CRITERIA KEYS ===` section to the grading prompt.
- Required every strength and weakness item to include straight double-quoted
  essay evidence.
- Added a prompt self-check so generic unquoted strengths/weaknesses are treated
  as invalid before JSON output.
- Tightened paragraph feedback quote instruction to max 30 words.
- Updated prompt regression tests and closed Phase 2 plus the parent plan.

## Verification

- `pnpm --filter @writebuddy/api test:grading`: 30 pass.
- `pnpm typecheck`: pass.
- `pnpm run check`: pass.
- `git diff --check`: pass.
- Live smoke `grading-eval-20260702T1358-phase2-smoke.jsonl`: schema pass,
  all 4 criteria include `subCriteria`, 4 paragraph feedback entries, all
  strengths/weaknesses include straight double-quoted evidence, paragraph quote
  lengths are 15/12/16/17 words.

## Decisions

- Kept new fields optional in contracts; this change only tightens prompt output
  instructions and tests.
- Did not add runtime schema enforcement for quote evidence or paragraph count;
  current phase owns prompt behavior, not a stricter API contract.
- No evergreen docs update needed; plan docs and journal capture close-out.

## Next

- Monitor live grading variance across broader evals if stricter output
  adherence becomes product-critical.

Unresolved questions:
- None.
