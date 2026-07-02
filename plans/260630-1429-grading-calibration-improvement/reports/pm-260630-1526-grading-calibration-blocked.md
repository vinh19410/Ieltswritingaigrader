# PM Status Report: Grading Calibration Improvement

Generated: 2026-06-30 15:26 +07:00

## Plan Status

| Plan | Status | Progress | Priority | Next action |
| --- | --- | ---: | --- | --- |
| Grading Calibration Improvement | Blocked | 7/30 tasks | P1 | Add 10 high-band teacher-scored cases |

## Completed This Session

- Phase 1 audit complete.
- High-band under-score pattern verified with signed deltas.
- Dataset summary written.
- Existing 20-case private fixture dry-run validation passed.
- Phase 2 marked blocked instead of using synthetic or smoke data as private gold data.

## Blocker

| Blocker | Impact | Resolution |
| --- | --- | --- |
| Missing 10 teacher-scored high-band cases | Cannot run expanded baseline; cannot start prompt calibration safely | User provides/adds sanitized cases to private fixture |

## Verification

| Check | Result |
| --- | --- |
| `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --dry-run` | Pass |
| `pnpm --filter @writebuddy/api test:grading-evals` | Pass, 14/14 |
| `pnpm --filter @writebuddy/api typecheck` | Pass |

## Docs Impact

Minor:
- Updated `docs/project-roadmap.md` to note calibration audit complete and data blocker.
- Updated `docs/project-changelog.md` with private-safe audit/report progress.

No code contract, API behavior, schema, or production model change.

## Next Session

1. Add 10 sanitized high-band teacher-scored cases, balanced Task 1/Task 2.
2. Re-run dry-run validation.
3. Run expanded `gpt-4o-mini --repeat 2` baseline.
4. Score baseline into `reports/baseline/`.
5. Only then edit `SCORING_CALIBRATION_RULES`.

## Open Questions

- Can the user provide the 10 additional high-band teacher-scored cases?
