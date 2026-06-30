---
title: Grading Eval-first A/B Model Decision
description: >-
  Build an offline evaluation harness for IELTS grading so model/prompt changes
  are decided by measured quality, latency, and cost.
status: in-progress
priority: P1
effort: 17h
branch: codex/hide-leaderboard-menu
tags:
  - ai
  - grading
  - evals
  - openai
  - backend
blockedBy: []
blocks: []
created: '2026-06-30T04:19:08.824Z'
createdBy: 'ck:plan'
source: skill
---

# Grading Eval-first A/B Model Decision

## Overview

Create an eval-first A/B workflow before changing the production grading model. The plan builds a private gold dataset, an offline runner that reuses the current grading prompt, metrics for score accuracy/feedback quality/cost, and a decision report that says whether to keep `gpt-4o-mini`, switch to a better model, or improve prompt/schema first.

Core rule: no production model switch without evidence. The current API default is `gpt-4o-mini`; old plans mention `gpt-5.4-mini`, but this plan makes candidates config-driven so model access/pricing can change safely.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Build Gold Eval Dataset](./phase-01-build-gold-eval-dataset.md) | Completed |
| 2 | [Build Offline Grading Runner](./phase-02-build-offline-grading-runner.md) | Completed |
| 3 | [Add Metrics And Cost Reporting](./phase-03-add-metrics-and-cost-reporting.md) | Completed |
| 4 | [Run A/B Experiments](./phase-04-run-a-b-experiments.md) | In Progress |
| 5 | [Make Model Decision](./phase-05-make-model-decision.md) | Pending |

## Dependencies

- Existing grading path: `apps/api/src/grading/grading.service.ts`
- Prompt source of truth: `apps/api/src/grading/grading-prompt-builder.ts`
- Shared response boundary: `packages/contracts/src/grading-contracts.ts`
- Usage/cost reference: `apps/api/src/ai-usage-log/ai-usage-log.service.ts`, `apps/api/src/ai-usage-log/model-pricing.ts`
- Official OpenAI docs: [Evals](https://platform.openai.com/docs/guides/evals), [Structured Outputs](https://platform.openai.com/docs/guides/structured-outputs), [Models](https://platform.openai.com/docs/models), [Accuracy optimization](https://platform.openai.com/docs/guides/optimizing-llm-accuracy)
- Related stale plan: `plans/260527-2105-ai-grading-feature/` still says pending but grading code exists; no blocking dependency.

## Success Criteria

- Eval dataset has at least 20 sanitized IELTS essays, balanced Task 1/Task 2 and band 4.5-8.0.
- Runner compares current default model against at least one candidate model with identical prompt, payload, and schema validation.
- Report includes score MAE, within-0.5 accuracy, parse/schema failure rate, quote alignment rate, latency, token usage, and estimated cost/request.
- Decision gate is explicit: switch model, keep model and improve prompt/schema, or run another eval round.
- No raw learner essays, API keys, or private teacher notes committed to git.

## Out Of Scope

- No production model switch.
- No frontend experiment UI.
- No live traffic A/B.
- No public benchmark claims.
- No teacher workflow or paid eval marketplace.

## Open Questions

- Exact candidate model list and per-request cost ceiling.
- Whether user can provide 20-30 teacher-scored essays.
- Whether a human reviewer can blind-rank feedback quality for 5-10 sampled outputs.

## Validation Log

### Session 1 — 2026-06-30
**Trigger:** `/ck:plan validate` requested after initial plan creation.
**Questions asked:** 0 pending user confirmation. `AskUserQuestion` was unavailable in Default mode.

### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 22
- **Verified:** 22 | **Failed:** 0 | **Unverified:** 0

#### Verified Claims
1. [Fact Checker] `apps/api/src/grading/grading.service.ts` exists.
2. [Fact Checker] `apps/api/src/grading/grading-prompt-builder.ts` exists.
3. [Fact Checker] `packages/contracts/src/grading-contracts.ts` exists.
4. [Fact Checker] `apps/api/src/ai-usage-log/model-pricing.ts` exists.
5. [Fact Checker] `packages/contracts/src/grading-error-quote-alignment.ts` exists.
6. [Fact Checker] `apps/api/src/grading/grading.service.spec.ts` exists.
7. [Fact Checker] `apps/api/src/scripts/seed-vocabulary-cache.ts` exists as the current API-local script pattern.
8. [Fact Checker] Related stale plan directory exists at `plans/260527-2105-ai-grading-feature/`.
9. [Fact Checker] Current grading model fallback is `gpt-4o-mini` in `grading.service.ts`.
10. [Fact Checker] Production grading currently uses JSON mode via `response_format: { type: 'json_object' }`.
11. [Fact Checker] Production grading uses `GRADING_MAX_COMPLETION_TOKENS = 4096`.
12. [Fact Checker] `buildGradingPrompt` is exported and reusable.
13. [Contract Verifier] `essayTypeSchema` is exported from shared grading contracts.
14. [Contract Verifier] `gradingResponseSchema` includes overall band, four criteria, essay, and errors.
15. [Contract Verifier] `gradingResponseSchema.omit({ essay: true })` is compatible with runner validation intent because `essay` is the only production-only field added after model output.
16. [Contract Verifier] Quote alignment helpers `alignEssayQuoteToText` and `alignGrammarErrorsToEssay` are exported.
17. [Contract Verifier] API package already has `tsx` available.
18. [Contract Verifier] API package does not yet have `eval:grading`; plan correctly marks it as a modification.
19. [Flow Tracer] Current grading path builds prompt before OpenAI call and parses/validates response before persistence.
20. [Scope Auditor] New eval files live outside production `apps/api/src/grading/`, so plan avoids mutating runtime grading behavior during harness creation.
21. [Scope Auditor] Roadmap confirms real grading service is still in progress and not production-hardened.
22. [Scope Auditor] `.gitignore` already ignores env files; plan adds more ignored private eval paths for learner data.

#### Pending Validation Decisions
- Dataset source: require 20-30 teacher-scored essays vs smaller smoke-only set.
- Candidate model policy: config-driven vs fixed mini-only vs include flagship.
- Decision gate: metrics + blind human review vs metrics-only vs human-first.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-build-gold-eval-dataset.md, phase-02-build-offline-grading-runner.md, phase-03-add-metrics-and-cost-reporting.md, phase-04-run-a-b-experiments.md, phase-05-make-model-decision.md.
- Decision deltas checked: 0, because validation interview is pending.
- Reconciled stale references: 0.
- Unresolved contradictions: 0.
