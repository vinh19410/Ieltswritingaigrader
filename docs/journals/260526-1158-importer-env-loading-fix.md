# Importer Env Loading Fix

Date: 2026-05-26

## What Changed

- Reproduced importer failure where `MONGODB_URI` in `.env` was ignored.
- Added importer env loading from shell, `apps/api/.env`, then root `.env`.
- Added regression coverage for env file loading and missing env-file tolerance.
- Updated README and changelog with the importer env precedence.

## Impact

- Local importer commands now work with committed-safe `.env` placement.
- Shell-provided values still take precedence over file values.
- Existing config validation still reports `Missing MONGODB_URI` when no source provides it.

## Verification

- `pnpm --filter @ielts-writing-ai-grader/api test:writing-questions-importer`
- `pnpm run check`
- Importer repro now proceeds past env config and reports missing input file instead.

## Open Questions

None.
