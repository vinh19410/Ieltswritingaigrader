---
title: "Enrich grading feedback with vocabulary enhancements and on-demand rewrite"
description: "Add LexiBot-style vocabulary enhancement to grading results and generate full-essay rewrite feedback on demand without changing existing score fields."
status: completed
priority: P2
branch: "develop"
tags: [feature, ai, grading, backend, frontend, contracts]
blockedBy:
  - 260701-1400-enrich-grading-response-paragraph-feedback-subcriteria
  - 260630-1429-grading-calibration-improvement
blocks: []
created: "2026-07-02T03:25:59.641Z"
createdBy: "ck:plan"
source: skill
---

# Enrich grading feedback with vocabulary enhancements and on-demand rewrite

## Overview

Turn brainstorm `plans/reports/brainstorm-260702-0941-enrich-grading-feedback-vs-lexibot-report.md` into the first roadmap step: Gap 3 vocabulary enhancements + Gap 4 full-essay rewrite.

Scope held: additive fields only. Keep current scoring, errors, `subCriteria`, and `paragraphFeedback` behavior intact. Validation decision: keep `vocabularyEnhancements` and `fullEssayRewrite` optional, request `vocabularyEnhancements` during normal grading, and move `fullEssayRewrite` to an on-demand authenticated endpoint before implementation.

## Current Facts

- `gradingResponseSchema` already owns the shared result boundary.
- `GradingService` validates model output with `gradingResponseSchema.omit({ essay: true })`.
- `grading_results` persists optional `paragraphFeedback` today; saved submission detail replays it.
- Current grading responses do not expose a submission identifier; on-demand rewrite needs an additive `submissionId` so normal, saved, and Full Test result views can target the saved essay.
- Eval quote-alignment gate checks only `errors[].examples[].text`; new fields do not need quote alignment, but prompt changes can still regress existing quote quality.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contract and response shape](./phase-01-contract-and-response-shape.md) | Completed |
| 2 | [Vocabulary prompt, persistence, and on-demand rewrite](./phase-02-prompt-and-persistence.md) | Completed |
| 3 | [Results UI](./phase-03-results-ui.md) | Completed |
| 4 | [Validation and eval gates](./phase-04-validation-and-eval-gates.md) | Completed |

## Cross-Plan Dependencies

| Relationship | Plan | Why |
| --- | --- | --- |
| Blocked by | `260701-1400-enrich-grading-response-paragraph-feedback-subcriteria` | Baseline enrichment still `in-progress`; this plan extends same response contract/UI surface. |
| Blocked by | `260630-1429-grading-calibration-improvement` | Calibration owns prompt-quality acceptance; this plan changes `grading-prompt-builder.ts`. |
| Related | `260630-1117-grading-eval-first-ab-model-decision` | Reuse eval harness; not a blocker. |
| Related | `260628-1940-grading-results-section-grid-redesign` | Results layout overlap; preserve reusable `GradingResults` callers. |

## Acceptance Criteria

- New optional fields: `vocabularyEnhancements[]` and `fullEssayRewrite`.
- Fresh grading results expose an optional `submissionId` so the UI can request the on-demand rewrite for normal, file, saved, and Full Test results.
- Existing responses without new fields still validate and render.
- `vocabularyEnhancements` is requested during grading and persists to `grading_results`.
- `fullEssayRewrite` is generated only after user action, persists to `grading_results`, and replays in submission detail.
- Results UI shows vocabulary and a rewrite generate/view section without breaking normal, saved, or Full Test result callers.
- API grading tests, grading persistence tests, contracts build, API typecheck, web typecheck pass.
- Eval report exposes vocabulary coverage and confirms no regression in schema, finish reason, quote alignment, and grading cost/latency thresholds.
- Rewrite endpoint tests prove auth ownership, cached replay, persistence, and non-empty rewrite response.

## Out Of Scope

- Gap 1 structural sentence-role feedback.
- Gap 2 style suggestions.
- Gap 5 band-descriptor label shape change.
- New payment/quota tiers for rewrite generation; reuse existing auth/quota primitives only.

## Open Questions

None.

## Blocker Gate

Decision confirmed on 2026-07-02: wait for both blocker plans to complete before implementation handoff/cook. Do not proceed on current `develop` while either blocker remains `in-progress`.

Current blocker check on 2026-07-02:

- `260701-1400-enrich-grading-response-paragraph-feedback-subcriteria` — `in-progress`, 3/4 phases complete; Phase 2 live AI verification remains.
- `260630-1429-grading-calibration-improvement` — `in-progress`, 4/6 phases complete; Phase 3 prompt iteration and Phase 6 teacher review remain.

Result: keep this plan `pending` and blocked by both plans.

## Validation Log

### Session 1 — 2026-07-02
**Trigger:** `/ck:plan validate plans/260702-1025-enrich-grading-vocabulary-rewrite-feedback/plan.md`
**Questions asked:** 3

#### Verification Results

- **Tier:** Standard
- **Claims checked:** 27
- **Verified:** 27 | **Failed:** 0 | **Unverified:** 0

#### Verified Claims

1. [Fact Checker] `packages/contracts/src/grading-contracts.ts` exists and defines `paragraphFeedbackSchema` plus `gradingResponseSchema`.
2. [Contract Verifier] `fileGradingResponseSchema` extends `gradingResponseSchema`, so additive fields on the base schema flow into file grading responses.
3. [Contract Verifier] `fullTestGradingSubmitResponseSchema` uses `gradingResponseSchema` for `task1Result` and `task2Result`.
4. [Contract Verifier] `submissionDetailSchema` uses `gradingResponseSchema.omit({ essay: true }).nullable()` for `gradingResult`.
5. [Fact Checker] `GradingService` validates model output with `gradingResponseSchema.omit({ essay: true }).safeParse(parsed)`.
6. [Fact Checker] `GradingService` currently persists selected grading fields manually into `grading_results`.
7. [Fact Checker] `SubmissionsService.findOne` reconstructs selected grading fields manually for saved submission detail.
8. [Fact Checker] `buildGradingPrompt` exists and currently requests `paragraphFeedback`, but not `vocabularyEnhancements` or `fullEssayRewrite`.
9. [Fact Checker] Production grading currently uses `GRADING_MAX_COMPLETION_TOKENS = 8000`.
10. [Fact Checker] Eval grading currently uses separate `GRADING_EVAL_MAX_COMPLETION_TOKENS = 8000`.
11. [Contract Verifier] `GradingResults` is the common normal/saved/full-test result surface.
12. [Fact Checker] `GradingResults` renders `GradingParagraphFeedbackSection` before `ResultActionsSection`, matching the planned insertion point.
13. [Fact Checker] `GradingParagraphFeedbackSection` already uses `Collapsible`, `Card`, and compact result styling patterns.
14. [Contract Verifier] Full Test results pass task results through `GradingResults`.
15. [Contract Verifier] Full Test localStorage persistence keeps whole `GradingResult` objects, so optional unknown result fields are display-safe after contract typing updates.
16. [Fact Checker] `apps/web/src/i18n/locales/en/common.json` and `apps/web/src/i18n/locales/vi/common.json` exist.
17. [Fact Checker] `gradingEvalModelOutputSchema` is `gradingResponseSchema.omit({ essay: true })`.
18. [Fact Checker] Eval model calls record `finishReason`, latency, prompt/completion/total tokens, and schema success.
19. [Fact Checker] Eval feedback metrics already compute quote alignment from `errors[].examples[].text` only.
20. [Fact Checker] Eval metrics expose detail/model interfaces that can accept new optional-field metrics.
21. [Fact Checker] Eval report writer emits Markdown, CSV, JSON, and a human review CSV template.
22. [Fact Checker] API scripts include `test:grading`, `test:grading-evals`, `eval:grading`, and `score:grading-eval`.
23. [Fact Checker] Contracts package has a `build` script.
24. [Fact Checker] API and web packages both have `typecheck` scripts.
25. [Fact Checker] Blocker plan `260701-1400-enrich-grading-response-paragraph-feedback-subcriteria` is still `in-progress`.
26. [Fact Checker] Blocker plan `260630-1429-grading-calibration-improvement` is still `in-progress`.
27. [Contract Verifier] Both blocker plans touch prompt/eval response behavior, so keeping `blockedBy` is justified.

#### Questions & Answers

1. **[Scope]** How should implementation handle the two in-progress blocker plans already listed in this plan?
   - Options: Wait for both blockers before cooking | Proceed on current `develop` and manually merge overlap | Remove blocker relationship
   - **Answer:** Wait for both blockers before cooking.
   - **Rationale:** Both blockers touch prompt/eval behavior. Starting early can create merge churn or invalidate acceptance gates. Re-check blocker status before implementation handoff.
2. **[Architecture]** For `fullEssayRewrite`, which delivery policy should the plan lock before cooking?
   - Options: Inline first with live eval plus explicit cost/latency sign-off | Switch to on-demand endpoint now | Inline always unless tests fail
   - **Answer:** Switch to on-demand endpoint now
   - **Rationale:** Inline rewrite is fastest to build but may make grading slower, more expensive, or more likely to truncate.
3. **[Contract]** How strict should the new fields be in the shared response schema?
   - Options: Optional fields with eval coverage gates | Optional fields but `vocabularyEnhancements` min 8 when present | Required fields for new grading outputs
   - **Answer:** Optional fields with eval coverage gates
   - **Rationale:** Optional fields preserve old data and model compatibility; stricter schema catches omission earlier but can increase grading failures.

#### Confirmed Decisions

- No implementation handoff yet because both blocker plans are still `in-progress`.
- Wait for both blocker plans to complete before cooking this plan.
- Verification found no failed factual claims against the current codebase.
- Keep `blockedBy` relationships until the user explicitly changes blocker policy.
- Full essay rewrite is on-demand now, not inline in the normal grading response.
- `vocabularyEnhancements` and `fullEssayRewrite` stay optional in shared schemas; coverage is enforced by eval/tests, not by required schema fields.

#### Action Items

- [x] User confirms blocker policy.
- [ ] Re-check both blocker plans are complete before implementation handoff.
- [x] User confirmed on-demand rewrite policy.
- [x] User confirmed optional schema policy.

#### Impact on Phases

- Phase 1: keep new fields optional and add optional `submissionId`/rewrite endpoint response shape for on-demand targeting.
- Phase 2: request only vocabulary during grading; add separate on-demand rewrite generation, auth ownership check, persistence, and cached replay.
- Phase 3: render rewrite as a generate/view section that calls the on-demand endpoint.
- Phase 4: remove inline rewrite acceptance gate; validate vocabulary in grading eval and rewrite via endpoint tests/smoke.

### Session 2 — 2026-07-02
**Trigger:** User requested blocker gate check before proceeding with this plan.

#### Blocker Check

- `ck plan status plans/260701-1400-enrich-grading-response-paragraph-feedback-subcriteria/plan.md`: `in-progress`, 3/4 phases complete. Phase 2 remains `in-progress`.
- `ck plan status plans/260630-1429-grading-calibration-improvement/plan.md`: `in-progress`, 4/6 phases complete. Phase 3 remains `in-progress`; Phase 6 remains `pending`.

#### Decision

- Do not proceed with this plan yet.
- Keep `blockedBy` relationships unchanged.
- Re-run blocker check after both blocker plans report complete/completed.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-contract-and-response-shape.md`, `phase-02-prompt-and-persistence.md`, `phase-03-results-ui.md`, `phase-04-validation-and-eval-gates.md`
- Decision deltas checked: 6 validation decisions/listing updates
- Reconciled stale references: 6 (`Open Questions`, blocker policy, overview, Phase 2 prompt/persistence, Phase 3 UI, Phase 4 eval gates)
- Unresolved contradictions: 0
- Unresolved validation questions: 0
