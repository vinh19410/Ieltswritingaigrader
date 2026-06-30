---
date: 2026-06-30
topic: grading calibration audit blocked
---

# Grading Calibration Audit Blocked

## Context

`gpt-4o-mini` grading calibration plan aimed to reduce high-band under-scoring without switching models or inflating low/mid essays.

## What Happened

- Completed private-safe calibration error audit.
- Verified target band >= 7 is the weak bucket: MAE 1.21, 0/7 within 0.5.
- Verified target band < 7 remains stable: MAE 0.31, 13/13 within 0.5.
- Wrote dataset summary and PM status report.
- Marked Phase 1 complete and Phase 2 blocked.
- Did not edit prompt because expanded 30-case dataset is not available.

## Decisions

- Do not use synthetic smoke fixtures as teacher-scored gold data.
- Do not run expanded baseline until 10 more high-band teacher-scored cases are added.
- Keep production prompt, API contract, schema, and model unchanged.

## Validation

- `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --dry-run`
- `pnpm --filter @writebuddy/api test:grading-evals`
- `pnpm --filter @writebuddy/api typecheck`

All passed.

## Next

Add 10 sanitized high-band teacher-scored cases, balanced across Task 1 and Task 2. Then run `gpt-4o-mini --repeat 2` baseline before any prompt calibration.

## Open Questions

- Can the user provide the 10 additional high-band teacher-scored cases?
