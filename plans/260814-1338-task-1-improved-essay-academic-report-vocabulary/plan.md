---
title: "Task 1 improved essay academic report vocabulary"
description: "Prompt-only change making Task 1 improved-essay suggested vocabulary (topicCollocations) selective, academic, and comparison/report-oriented."
status: completed
priority: P2
effort: 2h
issue: 188
branch: feat/188-task1-academic-report-vocabulary
tags: [backend, api, ielts-grading]
blockedBy: []
blocks: []
created: 2026-08-14
---

# Task 1 improved essay academic report vocabulary

## Overview

Owner request (VI): "Từ vựng gợi ý trong phần bài viết cải thiện task 1 phải selective, học thuật, ngôn ngữ so sánh hoặc report" — Task 1 improved essay ("So sánh & Cải thiện") suggested vocabulary must be selective, academic, and favor comparison/report language over generic topic words. Fix is prompt-only inside `buildFullEssayRewritePrompt()` (`apps/api/src/grading/grading-rewrite-prompt-builder.ts:185`), gated by existing `isTask1` flag (line 195). Hard constraint: contracts validation requires each of 10 phrases to appear in returned paragraphs (case-insensitive, whitespace-normalized substring match — `improvedEssayCollocationPhraseMatchesRewrite`, `packages/contracts/src/improved-essay-collocation-alignment.ts:27-35`; generation-time mismatch repair driven by `prepareImprovedEssayCollocationsForRewrite` `:37-59` via `apps/api/src/grading/grading-generated-rewrite-response.ts:121`), so guidance must steer BOTH the collocation selection AND the rewrite body wording to keep them aligned.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Task 1 system + user collocation rules require selective academic comparison/report vocabulary with type-aware hint lines (chart/map/process) | P1 |
| 2 | Task 1 rewrite body instructed to use the same academic report language (lexicon consistency with verbatim validation) | P1 |
| 3 | Task 2 prompt output byte-identical; contracts/validation/UI untouched | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Task 1 academic report vocabulary guidance in rewrite prompt](./phase-01-start.md) | Completed |
| 2 | [Prompt tests and regression verification](./phase-02-prompt-tests-and-regression-verification.md) | Completed |

Phase 2 depends on Phase 1.

## Success Criteria

- [x] Task 1 prompts contain selective/academic/comparison-report collocation guidance + type-aware hints (incl. table/no-time-axis clause) + lexicon-consistency line + example guard
- [x] Task 1 collocation repair guidance carries the academic-report constraint (single repair attempt must preserve the feature)
- [x] Task 2 system and user prompts byte-identical to pre-change output, enforced by full-string equality gate
- [x] Task 1 prompts still enforce: exactly 10 collocations, verbatim-in-paragraphs, IPA rules, meaningVi under 12 words
- [x] Focused prompt-builder tests + `test:grading` + typecheck all green

## Out of Scope

- Semantic/loose-match fallback for verbatim collocation validation — rejected by controller (see Risks)
- Any change to `packages/contracts` (incl. `improved-essay-collocation-alignment.ts`), validation logic, web UI
- Any Task 2 behavior change; schema/output-shape changes

## Risks

- Collocation-mismatch risk (corrected model): there is NO repair loop — the validated generation allows exactly one repair attempt then fails the whole rewrite (`apps/api/src/ielts-writing-framework/validated-writing-generation.ts:36,72-73`); `parseGeneratedRewriteResponse` rejects the entire response when any of the 10 phrases mismatches (`apps/api/src/grading/grading-generated-rewrite-response.ts:110-117`). Failure impact = the user receives NO improved essay for that submission. Mitigations: lexicon-consistency line with hard "select from wording the paragraphs actually use" clause (Phase 1 step 4); Task 1-aware collocation repair guidance so the single repair attempt preserves the academic-report constraint (Phase 1 step 5c); post-deploy monitor `collocation_mismatch` failureCode volume in rewrite logs (`grading-rewrite-generation.ts:141-148`) — if Task 1 mismatch rate grows materially vs baseline, iterate prompt wording (not validation).
- Register-vs-voice conflict: mandating academic register for the rewrite body can collide with "realistic student voice" (prompt-builder line 220) and "do NOT add statistics/claims not present" (line 225) on weak/static-data essays. Mitigation: register worded as prioritize-clause ("where the source data supports it"); consistency clause stays hard.
- Canned-example convergence: fixed example phrases + substring validation invite example-lifting. Mitigation: "illustrate register only — never reuse unless the visual's data supports that phrase" guard (Phase 1).
- Same-file overlap: in-progress plan `plans/260728-1435-fix-rewrite-repair-word-over-max-conflict/` also edits `grading-rewrite-prompt-builder.ts` (repair-requirement blocks — adjacent to this plan's Task 1 repair-guidance ternaries, no longer fully disjoint). Mitigation: whichever merges second rebases first; re-run full grading tests after both land; the full-string Task 2 byte-identity gate (Phase 1 step 8) catches accidental Task 2 drift during conflict resolution.
- Type-detection limits: `normalizeWritingQuestionType` cannot distinguish time-series vs static charts from `type` alone; `table`, `mixed`, `unknown` types fall into the chart fallback branch. Mitigation: chart hint includes both trend and comparison/proportion examples with pick-by-evidence wording plus an explicit "if the visual has no time axis, use only comparison/proportion language" escape (mirroring `buildGenerationRules` else-branch `ielts-writing-framework.ts:37-38`), and a `table` fixture assertion.

## Red Team Review

### Session — 2026-08-14
**Findings:** 10 (10 accepted, 0 rejected) — deduplicated from 2 reviewers (Security Adversary, Assumption Destroyer; Light-tier Fact Checker verified 19/21 line/symbol claims VERIFIED, 1 FAILED → census finding)
**Severity breakdown:** 1 Critical, 3 High, 6 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | No repair loop exists — single repair then whole-rewrite failure; risk model understated impact; repair instructions conflict with new guidance | Critical | Accept | plan.md Risks, phase-01 Req + step 5c + Risks |
| 2 | Repair path serves generic vocabulary (no Task 1 guard; "keep the same paragraph wording") | High | Accept (merged into #1) | phase-01 Req + step 5c |
| 3 | No behavioral/eval verification of the owner's actual goal | High | Accept (modified: best-effort optional eval, non-blocking — API key/cost is an external constraint) | phase-02 step 6 |
| 4 | Task 2 byte-identity only marker-asserted + one manual diff — no durable enforcement | High | Accept | phase-01 step 8 + Non-functional, phase-02 |
| 5 | Canned-example convergence via fixed examples + verbatim constraint | Medium | Accept | phase-01 Req guard + illustrative block |
| 6 | table/mixed/unknown types fall into chart-trend hint branch | Medium | Accept | phase-01 Req + chart hint clause + table fixture |
| 7 | Caller census wrong: `grading-rewrite.service.test.ts` (9 direct calls) unlisted; `grading-rewrite-generation.test.ts` has 0 | Medium | Accept | phase-02 Related Files + Risks + step 2 |
| 8 | Validation is case-insensitive substring, not strict verbatim; wrong export cited for repair path | Medium | Accept | plan.md Overview, phase-01 Req |
| 9 | Test spec "assert what the helper actually emits" is a phantom test | Medium | Accept | phase-01 step 6 (one-way assertions) |
| 10 | User prompt line 276 keeps conflicting "topic-related" framing | Medium | Accept | phase-01 Req + step 5b |
| 11 | Lexicon-consistency line conflicts with realistic-voice/no-new-data rules | Medium | Accept | phase-01 Req + illustrative wording + Risks |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-prompt-tests-and-regression-verification.md
- Decision deltas checked: 11 (repair model correction, line 276 ternary, repair-path Task 1 guidance, byte-identity machine gate, table/mixed/unknown coverage, example guard, prioritize-clause register wording, caller census, substring-match citation, one-way type assertions, optional eval step)
- Reconciled stale references: 6 (plan.md risk bullet 1 rewritten; phase-02 "repair blocks untouched" claim corrected — Phase 1 now touches Task 1 repair guidance; phase-02 read-only targets replaced; "manual diff once" replaced by equality gate; census sentence corrected; verbatim citation replaced)
- Unresolved contradictions: 0

<!-- slug: task-1-improved-essay-academic-report-vocabulary -->
