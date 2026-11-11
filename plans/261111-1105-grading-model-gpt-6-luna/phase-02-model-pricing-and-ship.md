# Phase 02: Model pricing, release metadata, and beta ship

## Context
- Issue: `#281`
- Parent plan: `./plan.md`

## Requirements
- Add `'gpt-6-luna': { input: 0.10, output: 0.50 }` to `MODEL_PRICING` in `apps/api/src/ai-usage-log/model-pricing.ts` per OpenAI GPT-6 Luna published rates (`$0.10`/1M input, `$0.50`/1M output; cached input `$0.01`/1M unmodelled).
- Keep `'gpt-5.6-luna': { input: 0.20, output: 1.20 }` (and `'gpt-4o-mini'`, `'gpt-5.4-mini'`, `'deepseek-v4-flash'`) in `MODEL_PRICING` so historical `ai_usage_logs` retain accurate cost calculation in `/admin`.
- Add unit tests in `apps/api/src/ai-usage-log/model-pricing.test.ts` pinning `gpt-6-luna` (`0.6` for 1M input + 1M output) and `gpt-5.6-luna` (`1.4` for 1M input + 1M output).
- Bump workspace version in root `package.json` (`0.0.65` → `0.0.66`) and record the beta entry in `docs/project-changelog.md` once integrated.

## Files Owned
- `apps/api/src/ai-usage-log/model-pricing.ts`
- `apps/api/src/ai-usage-log/model-pricing.test.ts`
- `package.json` (orchestrator post-integration)
- `docs/project-changelog.md` (orchestrator post-integration)

## Implementation Steps
1. Add `'gpt-6-luna'` pricing entry and update comments in `model-pricing.ts`.
2. Add `gpt-6-luna` and `gpt-5.6-luna` rate assertions in `model-pricing.test.ts`.
3. After merging piece branches into integration worktree, bump `package.json` patch version, update `docs/project-changelog.md`, mark plan `completed`, run `pnpm run test:ci`, open PR to `develop`, run isolated review, and merge.

## Validation
- `node --import tsx --test apps/api/src/ai-usage-log/model-pricing.test.ts`
- `pnpm run test:ci`

## Risks & Rollback
- Preserving `gpt-5.6-luna` prevents historical cost reporting regression if environments roll back via `OPENAI_MODEL=gpt-5.6-luna`.
