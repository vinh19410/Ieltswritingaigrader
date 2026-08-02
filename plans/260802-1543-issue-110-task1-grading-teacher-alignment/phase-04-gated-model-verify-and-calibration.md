---
title: "Phase 4: Gated model verify + calibration"
status: todo
---

# Phase 4: Gated model verify + calibration

## Overview

Gated, ops-heavy phase. Verify whether `gpt-5.6-luna` exists on the configured OpenAI-compatible endpoint via a READ-ONLY `/v1/models` call; if available set runtime env `OPENAI_MODEL_TASK1=gpt-5.6-luna`, else fallback `gpt-4o`. Then run the existing grading-evals regression to measure Task 1 MAE against the teacher sample and record the result. The env switch is an OPS action (not committed — `OPENAI_MODEL_TASK1` lives in runtime env, `apps/api/.env.example:8` shows it commented). The only COMMITTABLE deliverable is documentation of the model decision + MAE, and optionally adding the teacher-sample bar chart as a regression eval case.

Depends on: Phase 1 + Phase 2 merged (calibration must measure the combined taxonomy+guidance effect). Runs AFTER them.

## Files

- Modify: `docs/system-architecture.md` (record model decision + measured MAE near the existing calibration note at line ~295 and the eval-harness note at line ~181).
- Optional create/modify: `apps/api/src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json` (add a Task 1 teacher-sample case) — ONLY if the teacher source is available (see blocker below).

Read-only context: `grading-openai-runtime.ts:26-31` (`resolveModelForTask` reads `OPENAI_MODEL_TASK1`), `apps/api/.env.example:6-8`, `apps/api/src/grading-evals/` harness (`writing-framework-grading-regression.ts`, `run-grading-eval.ts`, `load-grading-eval-cases.ts`), `docs/system-architecture.md:181,295` (baseline: 30 cases, Overall MAE 0.72).

## Blockers / preconditions (verify first)

1. `gpt-5.6-luna` reality — call `/v1/models` on the configured `baseURL` with the configured API key (read-only). If listed AND JSON/structured-output compatible → use it. Else fallback `gpt-4o`. Do NOT switch blind.
2. Teacher-sample source — `raw-data/teacher-granding-sample.md` is NOT present in this worktree (`raw-data/` dir absent, likely gitignored). If it cannot be obtained, the "add teacher-sample regression case" sub-task is SKIPPED and MAE is measured on the existing baseline cases only (all currently Task 2 — note that a Task-1-specific MAE then needs at least one Task 1 case; flag this gap).
3. Live eval needs `OPENAI_API_KEY` (`docs/system-architecture.md:181`). Dry-run/unit tests are key-free but do not produce MAE.

## Steps (ops + minimal code)

1. Verify model availability (read-only `/v1/models`). Record: model id used (luna or gpt-4o fallback), and JSON-mode compatibility result.
2. Set runtime env `OPENAI_MODEL_TASK1=<chosen>` in the deployment/runtime env (NOT committed; note in PR body). Confirm `resolveModelForTask('task1', config)` would return it and Task 2 (`resolveModelForTask('task2',...)`) still returns `OPENAI_MODEL` (unit-coverable without a live call).
3. (Optional, if teacher source available) Add a Task 1 case to `writing-framework-grading-baseline-cases.json` mirroring the existing object shape (`id`, `task:'task1'`, `type:'bar chart'`, `question`, `essay`, `target:{overallBand, taskResponse, coherenceCohesion, lexicalResource, grammaticalRange}`) using the teacher's reference bands as `target`. Keep essay text within existing fixture conventions.
4. Run the grading eval / regression harness with the chosen model to produce candidate rows; compute Overall MAE via `computeGradingEvalMetrics` / `compareWritingFrameworkGradingRegression`. Record MAE, within-0.5 rate, and any schema failures.
5. Document in `docs/system-architecture.md`: chosen Task 1 model, why (luna available or fallback), measured MAE, comparison to 0.72 baseline, date 2026-08-02. Keep it a stateful calibration record (do not overwrite the historical 2026-07-13 note; append).

## Success criteria (verifiable)

- [ ] Model availability verified via read-only `/v1/models`; decision recorded (luna set, or documented fallback to `gpt-4o`).
- [ ] `OPENAI_MODEL_TASK1` set in runtime env (ops action noted in PR); Task 2 model resolution unaffected (`resolveModelForTask` unit behavior unchanged).
- [ ] Calibration run executed; Overall MAE recorded and `<= 0.72`. If MAE > 0.72, do NOT ship the model switch — record and escalate (env is reversible).
- [ ] `docs/system-architecture.md` updated with the model + MAE decision (append, not overwrite).
- [ ] If teacher-sample case added: it parses through the eval case loader and appears in the run; else the skip is documented with reason.
- [ ] `pnpm --filter @writebuddy/api test` + typecheck still pass (fixture JSON addition must not break `load-grading-eval-cases` / contract tests).

## Risk & rollback

- Risk (High×High): `gpt-5.6-luna` may not exist or may not support the strict JSON/structured output the prompt requires → grading breaks. Mitigation: `/v1/models` gate + JSON-mode check BEFORE switching; fallback `gpt-4o`. Env switch is instantly reversible (unset `OPENAI_MODEL_TASK1` → falls back to `OPENAI_MODEL`, `grading-openai-runtime.ts:31`).
- Risk (Med×Med): only Task 2 baseline cases exist → measured MAE may not reflect Task 1. Mitigation: add at least one Task 1 case (needs teacher source) or explicitly scope the MAE claim to available cases.
- Risk (Med×Med): new error type (Phase 1) shifts severity distribution → MAE could move. This phase is exactly where that is measured; if worse, hold the model switch and/or revisit severity.
- Risk (Low×Med): committing real teacher essay text to a fixture (privacy). Use only the anonymized reference sample; if in doubt, skip the fixture and measure on synthetic cases.
- Rollback: unset the env var (instant, no deploy); revert the docs append and the optional fixture case. No production code path changed.
