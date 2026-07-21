# Grading Calibration Prompt Local Complete

Generated: 2026-07-02T11:05:00+07:00

## Summary

Phase 3 prompt-only calibration is locally complete. Phase 4 is reopened because the new 2026-07-02 evidence-first candidate still needs live `gpt-4o-mini --repeat 2` eval and scoring before teacher review.

## Status

| Item | Status | Notes |
| --- | --- | --- |
| Phase 3 prompt edit | Complete | Evidence-first scoring, high-band evidence checks, conditional caps, low/mid guardrails |
| Regression test | Complete | Locks out stale low-band prior text |
| Local tests | Pass | `test:grading`, `test:grading-evals`, API typecheck |
| Workspace checks | Pass | `pnpm run typecheck`, `pnpm run check` |
| Eval dry-run | Pass | sample fixture dry-run only |
| Live eval | Blocked | needs explicit use of OpenAI key/private eval data |
| Phase 6 teacher review | Blocked | wait until Phase 4 gates pass |

## Files Changed In This Session

- `apps/api/src/grading/grading-prompt-builder.ts`
- `apps/api/src/grading/grading.service.spec.ts`
- `plans/260630-1429-grading-calibration-improvement/plan.md`
- `plans/260630-1429-grading-calibration-improvement/phase-03-implement-prompt-calibration-v1.md`
- `plans/260630-1429-grading-calibration-improvement/phase-04-run-eval-regression-gate.md`

## Verification

- `pnpm --filter @writebuddy/api test:grading` passed.
- `pnpm --filter @writebuddy/api test:grading-evals` passed.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm run typecheck` passed.
- `pnpm run check` passed.
- `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run` passed.
- Tester subagent confirmed same local gates pass.
- Code reviewer found no calibration-code blockers.

## Docs Impact

None yet. Do not update product docs until Phase 4 live eval and Phase 6 decision decide whether this prompt candidate is accepted.

## Next Steps

1. Run live Phase 4 eval with explicit approval to use OpenAI key/private eval cases.
2. Score the JSONL into `reports/calibrated/`.
3. Update `reports/grading-calibration-decision.md`.
4. Start Phase 6 teacher review only if Phase 4 gates pass.

## Open Questions

- Should live Phase 4 eval use `.env` credentials and private cases now, or wait for manual run outside this session?
