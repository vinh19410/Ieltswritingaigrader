---
date: 2026-06-30
topic: grading eval harness
---

# Grading Eval Harness

## Context

Executed `plans/260630-1117-grading-eval-first-ab-model-decision/plan.md` with `/ck:cook --auto`.

## What Happened

- Added CLI-only offline grading eval harness under `apps/api/src/grading-evals/`.
- Added private-safe eval schemas, synthetic smoke fixture, redaction guide, ignored private/output paths.
- Reused production `buildGradingPrompt` and grading output schema for candidate model runs.
- Added JSONL output, scorer, Markdown/CSV/JSON reports, missing-matrix checks, and human review template.
- Added strict pricing guard: unknown model pricing fails unless `--allow-unknown-cost`.
- Kept production grading default unchanged.

## Verification

- `pnpm --filter @writebuddy/api test:grading-evals` passed, 14/14.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm --filter @writebuddy/api build` passed.
- Dry-run passed without `OPENAI_API_KEY` and created no output file.
- Score CLI smoke passed with scrubbed report output.

## Decisions

- Synthetic fixture is smoke-only, not decision evidence.
- Phase 4 stays blocked until private teacher-scored essays, candidate list, and cost cap exist.
- Phase 5 interim recommendation is `insufficient-data`; no production model switch.

## Next

1. Add 20-30 sanitized private cases.
2. Confirm candidate models and cost ceiling.
3. Run 3-case real smoke, then full matrix.
4. Score output and update model decision report.

## Open Questions

- Candidate model list?
- Cost ceiling?
- Human reviewer for blind feedback ranking?
