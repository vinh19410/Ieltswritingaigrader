# Plan: Local prewarm script for Task 1/2 learning content with per-question tracking

Status: completed (2026-08-16)
Mode: `/ak:cook --auto`

Validation record: 899/899 API tests pass (12 new); typecheck clean except pre-existing `writing-guide-prompt-builder.test.ts:119` on develop; live dry-run CLI verified against the dev DB (762 published questions); NODE_ENV=production guard verified live; code-reviewer pass done — 2 medium findings fixed (summary survives report-write failure; --essay-version fails fast), 1 nit fixed (newline escape in MD reason).

## Outcome, Constraints, Non-goals

- **Outcome:** CLI script prewarms the full learning-content surface (writing guide → collocations → sample essay) for all published Task 1 + Task 2 questions, with a per-question × per-content tracking report (`success` (cached|generated) / `failed` / `error`).
- **Constraints:**
  - Local-only: refuses to run when `NODE_ENV=production`; never deployed, no HTTP endpoint, no cron.
  - Follows the existing nest-commander prewarm pattern (`prewarm-writing-guide`, `prewarm-sample-essay-framework`).
  - Phase order guide → collocations → essay (essay sourceHash digests guide + collocation caches).
  - One question failing must never abort the sweep.
  - No change to existing public service contracts (additive methods only).
- **Non-goals:** no new HTTP endpoints, no prod automation, no changes to lazy-generation serving behavior, no retry orchestrator.

## Acceptance criteria

1. `pnpm --filter @writebuddy/api prewarm:learning-content` runs dry-run by default (no AI calls); `--apply` prewarms all 3 content kinds for published questions, `--task task1|task2` optional scope.
2. Apply writes per-question records to `plans/reports/prewarm-learning-content-<ts>.json` + `.md` (repo root resolved by walking up to `pnpm-workspace.yaml`), each record `{questionId, task, type, title, content, status, detail, durationMs}` with `status ∈ {success, failed, error}`; `detail` carries cached/generated or the failure reason.
3. `failed` = domain/validation failure (AI validation issues, missing Task 1 visual, stale cache served, question not found). `error` = provider/infra failure (`OpenAI.APIError`).
4. Refuses to run when `NODE_ENV=production`.
5. Batch options `--batch-size` / `--batch-delay-ms` mirror `prewarm-writing-guide`; progress to stderr; final summary JSON on stdout; non-zero exit code when any record failed/errored (apply mode).
6. Unit tests cover: dry-run inventory, phase order, cached/generated/failed/error classification, local-only guard, batching, report writer output, new `CollocationService.prewarmQuestion` branches.
7. `pnpm --filter @writebuddy/api typecheck` + full API `test` pass.

## Phases

- [x] Phase 1 — Implementation (see `phase-01-implement.md`)
- [x] Phase 2 — Tests + validation (same file; 899/899 pass)

## Files

- New: `apps/api/src/writing-questions/learning-content-prewarm.service.ts`
- New: `apps/api/src/writing-questions/learning-content-prewarm-report.ts`
- New: `apps/api/src/commands/prewarm-learning-content.command.ts`
- New: `apps/api/src/writing-questions/learning-content-prewarm.service.test.ts`
- Modify: `apps/api/src/writing-questions/collocation.service.ts` (add `prewarmQuestion`)
- Modify: `apps/api/src/writing-questions/sample-essay-framework.service.ts` (expose `isEntryCurrent`)
- Modify: `apps/api/src/commands/commands.module.ts`, `apps/api/package.json`
- Docs: short README section for learning-content prewarm (all 3 commands)

## Risks / rollback

- Token cost on `--apply`: mitigated by dry-run default + cached skip (idempotent by version).
- Concurrent sweeps race: same constraint as existing commands — run one prewarm at a time (documented in command docblock).
- Rollback: additive-only change; `git revert` of the single commit restores prior behavior.
