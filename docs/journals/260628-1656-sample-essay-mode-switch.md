# Sample Essay Mode Switch

Date: 2026-06-28

## Summary

Implemented model-answer mode for real selected writing prompts. The submit page now fetches a sectioned sample essay lazily, shows a loading label, renders model content read-only/selectable, disables grading while in sample mode, and restores the learner's draft when toggled off.

## Changes

- Added additive `SampleEssayResponse` contracts.
- Added `GET /writing-questions/:id/sample-essay` with MongoDB cache, OpenAI first generation, exact section-id validation, and `sample_essay` usage logging.
- Added sample essay client query wiring and submit-page switch behavior.
- Hid sample mode for custom prompts, fallback prompts, revision mode, Full Test session, and Full Test Task 2 retry.
- Added stale-request protection so late sample fetches cannot overwrite another question's draft.

## Validation

- `pnpm --filter @writebuddy/contracts build`
- `pnpm --filter @writebuddy/api build`
- `pnpm --filter @writebuddy/web typecheck`
- `pnpm exec tsx --test src/writing-questions/*.test.ts` from `apps/api`
- `pnpm run check`

## Unresolved Questions

- Should sample essay first-generation requests use a lock to avoid duplicate AI calls under concurrent cache misses?
