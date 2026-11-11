# Phase 01: Runtime defaults, fallbacks, and .env.example

## Context
- Issue: `#281`
- Parent plan: `./plan.md`

## Requirements
- Update `GRADING_DEFAULT_MODEL` and `VISION_DEFAULT_MODEL` in `apps/api/src/grading/grading-openai-runtime.ts` to `'gpt-6-luna'`.
- Export `resolveSharedOpenAiModel(config: GradingModelConfigReader): string` from `grading-openai-runtime.ts` (returning `config.get<string>('OPENAI_MODEL')?.trim() || GRADING_DEFAULT_MODEL`) and reuse it inside `resolveModelForTask`, `OnboardingService`, and `FileExtractionService` so blank/unset `OPENAI_MODEL` consistently resolves to `'gpt-6-luna'`.
- Update `parseGradingEvalArgs` in `apps/api/src/grading-evals/parse-grading-eval-args.ts` to use `GRADING_DEFAULT_MODEL` instead of `'gpt-4o-mini'` when `--models`, `OPENAI_EVAL_MODELS`, and `OPENAI_MODEL` are omitted.
- Update comments referencing `gpt-5.6-luna` as the active `OPENAI_MODEL` in `grading.service.ts`, `file-extraction.service.ts`, `onboarding.service.ts`, and `apps/api/.env.example`, and set `OPENAI_MODEL=gpt-6-luna` + `# OPENAI_MODEL_TASK1=gpt-6-luna` in `apps/api/.env.example`.

## Files Owned
- `apps/api/src/grading/grading-openai-runtime.ts`
- `apps/api/src/grading/grading-openai-runtime.test.ts`
- `apps/api/src/grading/grading.service.ts`
- `apps/api/src/grading/file-extraction.service.ts`
- `apps/api/src/onboarding/onboarding.service.ts`
- `apps/api/src/grading-evals/parse-grading-eval-args.ts`
- `apps/api/src/grading-evals/parse-grading-eval-args.test.ts`
- `apps/api/.env.example`

## Implementation Steps
1. Update `GRADING_DEFAULT_MODEL` and `VISION_DEFAULT_MODEL` to `'gpt-6-luna'` and add `resolveSharedOpenAiModel` in `grading-openai-runtime.ts`.
2. Switch `FileExtractionService` and `OnboardingService` model initialization to `resolveSharedOpenAiModel(this.configService)` and update reasoning-budget comments to reference `gpt-6-luna`.
3. Update `grading.service.ts` reasoning-budget comment to `gpt-6-luna`.
4. Update `parse-grading-eval-args.ts` fallback to `GRADING_DEFAULT_MODEL`.
5. Update `apps/api/.env.example` to `OPENAI_MODEL=gpt-6-luna` and `# OPENAI_MODEL_TASK1=gpt-6-luna` with rollback guidance (`gpt-5.6-luna` or `gpt-4o-mini`).
6. Update `grading-openai-runtime.test.ts` and `parse-grading-eval-args.test.ts` to cover `gpt-6-luna` defaults and blank-env fallback behavior.

## Validation
- `pnpm --filter @writebuddy/api test:grading`
- `pnpm --filter @writebuddy/api test:grading-evals`

## Risks & Rollback
- Operators can roll back live environments immediately without redeploying by setting `OPENAI_MODEL=gpt-5.6-luna` (or `gpt-4o-mini`) in `.env`.
