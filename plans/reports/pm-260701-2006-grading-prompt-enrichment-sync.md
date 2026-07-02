# PM Status Sync - 260701 Grading Prompt Enrichment

## Snapshot

| Item | State |
|---|---|
| Trigger | Actual test missing `Phân tích từng đoạn văn` |
| Root cause | Prompt contract omitted `paragraphFeedback` while UI only renders it when present |
| Plan | `260701-1400-enrich-grading-response-paragraph-feedback-subcriteria` now in-progress |
| Phase 2 | Code implemented, live AI verification pending |

## Done

- Added red regression test proving prompt lacked `"paragraphFeedback"`.
- Updated prompt to request `subCriteria`, quoted strengths/weaknesses, and `paragraphFeedback`.
- Increased grading completion cap to 8000.
- Removed old shallow feedback word caps.
- Synced changelog, roadmap, architecture, codebase summary, plan status.

## Validation

- `pnpm --filter @writebuddy/api test:grading` passed, 26 tests.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm --filter @writebuddy/web typecheck` passed.
- `pnpm run check` passed.
- `git diff --check` passed.

## Unresolved Questions

- Need live OpenAI grading sample to confirm response includes `subCriteria` on all 4 criteria and >=2 `paragraphFeedback` entries.
