---
phase: 2
title: "Phase 2: Baseline re-stamp docs and workspace verification"
status: done
priority: P2
effort: "0.2h"
dependencies: [1]
---

<!-- Updated: Red-Team & Validation Session 1 - mechanical doc check, complete post-merge baseline+candidate provenance notes, hermetic dry-run, and gitignored output check -->

# Phase 2: Baseline re-stamp docs and workspace verification

## Goal

Document the fail-closed baseline and candidate `.jsonl` invalidation and post-merge re-stamping workflow in `docs/deployment-guide.md`, run hermetic CLI `--dry-run` smoke checks, and pass the full workspace CI gate (`pnpm run test:ci`) with zero residual eval output files.

## Files to Create / Modify

- Modify: `docs/deployment-guide.md`

## Tasks & Steps

### Task 2.1 — Document baseline/candidate invalidation, post-merge re-stamping, and literal constraint in `docs/deployment-guide.md`
- **Goal**: Record in `docs/deployment-guide.md` under `## Writing Framework Live Evaluation` how `GRADING_EVAL_MAX_COMPLETION_TOKENS` (`12000`) interacts with `stamp-writing-framework-baseline.ts` and `writing-framework-run-identity.ts`.
- **Target files and symbols**:
  - `docs/deployment-guide.md` (`## Writing Framework Live Evaluation` prose paragraph at line 381)
- **Steps**:
  1. Read `docs/deployment-guide.md` lines 336–385.
  2. Append two concise sentences to the paragraph at line 381 (immediately before `## Reverse Proxy Setup (Caddy)`):
     - Changing `GRADING_EVAL_MAX_COMPLETION_TOKENS` in `apps/api/src/grading-evals/call-grading-model.ts` (aligned to `12000` with production `GRADING_MAX_COMPLETION_TOKENS`) changes `generationConfigHash` and `sourceMaxCompletionTokens`, so a branch changing that cap cannot gate against an older-cap `origin/develop` baseline (nor self-baseline on the same commit/tree), and once merged to `origin/develop` operators must re-run both `baseline:writing-framework` (from updated `origin/develop`) and candidate `eval:writing-framework --baseline-runs "$BASELINE_PATH"` (from a subsequent candidate commit/tree so `baselineArtifactHash` and `generationConfigHash` match).
     - Keep `GRADING_EVAL_MAX_COMPLETION_TOKENS` as a plain base-10 integer literal (with no duplicate `GRADING_EVAL_MAX_COMPLETION_TOKENS =` text in preceding comments) because `stamp-writing-framework-baseline.ts` extracts its first regex match directly from `git show`.
- **Success criteria**: `docs/deployment-guide.md` (`## Writing Framework Live Evaluation`) accurately states the fail-closed baseline + candidate re-run workflow and the plain-integer literal rule.
- **Verify**: `node -e "const fs = require('node:fs'); const text = fs.readFileSync('docs/deployment-guide.md', 'utf8'); const section = text.split('## Writing Framework Live Evaluation')[1]?.split('## Reverse Proxy Setup')[0] ?? ''; for (const token of ['GRADING_EVAL_MAX_COMPLETION_TOKENS', '12000', 'generationConfigHash', 'sourceMaxCompletionTokens', 'baselineArtifactHash', 'baseline:writing-framework', 'plain base-10 integer literal']) { if (!section.includes(token)) { console.error('Missing token:', token); process.exit(1); } } console.log('deployment-guide verified');"` exits `0` and prints `deployment-guide verified`.

### Task 2.2 — Run hermetic CLI dry-runs, full workspace CI gate, and gitignored output cleanliness check
- **Goal**: Verify both eval entrypoints in hermetic `--dry-run` mode, pass `pnpm run test:ci` across all workspaces, and confirm zero `.jsonl` files exist in gitignored `apps/api/src/grading-evals/output/`.
- **Target files and symbols**:
  - `apps/api/src/grading-evals/run-grading-eval.ts` (dry-run CLI entrypoints)
  - Root `package.json` (`test:ci`)
  - `apps/api/src/grading-evals/output/` (gitignored eval artifact directory)
- **Steps**:
  1. Run hermetic dry-runs without `.env` auto-loading via `pnpm --filter @writebuddy/api exec tsx src/grading-evals/run-grading-eval.ts`:
     - `pnpm --filter @writebuddy/api exec tsx src/grading-evals/run-grading-eval.ts -- --input src/grading-evals/fixtures/sample-cases.json --models gpt-6-luna --concurrency 2 --max-attempts 2 --dry-run`
     - `pnpm --filter @writebuddy/api exec tsx src/grading-evals/run-grading-eval.ts -- --input src/grading-evals/fixtures/writing-framework-cases.json --models gpt-6-luna --judge-model gpt-5.4-mini --repeat 3 --concurrency 2 --max-attempts 2 --dry-run`
  2. Run `pnpm run test:ci` from the repository root (`pnpm test && pnpm run test:deploy-workflow && pnpm run check`).
  3. Run `git status --short --ignored apps/api/src/grading-evals/output/` and verify stdout is empty (zero untracked or gitignored eval artifacts).
- **Success criteria**: Both dry-runs print `Eval dry-run OK:`, `pnpm run test:ci` exits `0`, and `git status --short --ignored apps/api/src/grading-evals/output/` outputs zero lines.
- **Verify**: `pnpm --filter @writebuddy/api exec tsx src/grading-evals/run-grading-eval.ts -- --input src/grading-evals/fixtures/sample-cases.json --models gpt-6-luna --concurrency 2 --max-attempts 2 --dry-run && pnpm --filter @writebuddy/api exec tsx src/grading-evals/run-grading-eval.ts -- --input src/grading-evals/fixtures/writing-framework-cases.json --models gpt-6-luna --judge-model gpt-5.4-mini --repeat 3 --concurrency 2 --max-attempts 2 --dry-run && pnpm run test:ci && test -z "$(git status --short --ignored apps/api/src/grading-evals/output/)"` exits `0`.

## Verification

- Covered mechanically by Task 2.1 `Verify` and Task 2.2 `Verify`.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
