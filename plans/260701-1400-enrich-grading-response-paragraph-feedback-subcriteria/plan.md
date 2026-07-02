---
title: "Enrich Grading Response: Paragraph Feedback & Sub-criteria"
description: "Add per-paragraph feedback (quote/comment/rewrite) and sub-criteria scores to grading responses, modelled on LexiBot's output format."
status: completed
priority: P2
effort: "8-10h"
branch: "develop"
tags:
  - ai
  - grading
  - frontend
  - contracts
blockedBy: []
blocks:
  - 260702-1025-enrich-grading-vocabulary-rewrite-feedback
created: "2026-07-01T07:09:14.739Z"
createdBy: "ck:plan"
source: skill
---

# Enrich Grading Response: Paragraph Feedback & Sub-criteria

## Overview

Current grading responses are flat, short, and lack essay anchoring. LexiBot reference data (3 sample docx files in `raw-data/lexibot/`) shows per-paragraph analysis with quotes, Vietnamese comments, and English rewrites - plus sub-criteria scores per criterion. This plan adds those two layers while keeping all new fields optional for backward compatibility.

Current state: Completed. All phases are complete and live AI smoke verification confirms enriched grading output includes sub-criteria and paragraph feedback.

Brainstorm report: `plans/reports/brainstorm-260701-1400-enrich-grading-response-lexibot-style-report.md`

**Note:** Phase 2 touches `grading-prompt-builder.ts`, which is also in-scope for `260630-1429-grading-calibration-improvement` (currently `in-progress`). The patch was applied on top of the current prompt after the actual-test gap; calibration acceptance still remains separate.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contract schema extension](./phase-01-contract-schema-extension.md) | Completed |
| 2 | [Prompt builder update](./phase-02-prompt-builder-update.md) | Completed |
| 3 | [Frontend components](./phase-03-frontend-components.md) | Completed |
| 4 | [Tests](./phase-04-tests.md) | Completed |

## Dependencies

- Phase 2 depends on Phase 1 (prompt references new JSON shape from contracts)
- Phase 3 depends on Phase 1 (frontend types come from contracts package)
- Phase 4 depends on Phases 1–3
- External: `260630-1429-grading-calibration-improvement` still owns scoring-quality acceptance; this plan now only owns the enriched output contract prompt.

## Validation Log

### Session 1 — 2026-07-01
**Trigger:** Pre-implementation validation interview
**Questions asked:** 4

#### Questions & Answers

1. **[Architecture]** Test framework: Phase 4 said "Vitest" but grading.service.spec.ts uses `node:test`.
   - Options: node:test in grading.service.spec.ts | new grading-contracts.spec.ts | Vitest
   - **Answer:** node:test in grading.service.spec.ts
   - **Rationale:** Keep test framework consistent with existing project pattern.

2. **[Scope]** fileGradingResponseSchema and fullTestGradingSubmitResponseSchema extend gradingResponseSchema — paragraphFeedback will appear in their responses automatically.
   - Options: auto-inherit | exclude from file grading | decide later
   - **Answer:** Auto-inherit — paragraphFeedback flows to file grading and full test responses
   - **Rationale:** YAGNI; no need to explicitly exclude. File and full-test grading benefit from paragraph feedback too.

3. **[Architecture]** GradingResults.tsx is 96 lines and will exceed 200 after additions.
   - Options: create component files immediately | inline first then split
   - **Answer:** Create `grading-sub-criteria-grid.tsx` and `grading-paragraph-feedback-section.tsx` immediately
   - **Rationale:** Matches the 200-line modularization rule; cleaner from the start.

4. **[Risks]** Plan 260630-1429-grading-calibration-improvement is in-progress and also modifies grading-prompt-builder.ts.
   - Options: start other phases first | complete 260630-1429 first | implement and resolve conflict later
   - **Answer:** Complete 260630-1429 before starting Phase 2
   - **Rationale:** Avoid merge conflicts in the same file; Phase 1 and 3 can proceed independently.

#### Confirmed Decisions
- Tests: node:test in grading.service.spec.ts — consistent with existing pattern
- Derived schemas: auto-inherit paragraphFeedback — no exclusion needed
- Frontend: split into 2 component files immediately (not inline first)
- Phase 2 start: blocked on 260630-1429 completion

#### Action Items
- [x] Fix Phase 4: remove Vitest reference, specify node:test in grading.service.spec.ts
- [x] Fix Phase 3: clarify component files are created immediately (not conditionally)
- [x] Fix Phase 2: make 260630-1429 blocker explicit and non-optional

#### Whole-Plan Consistency Sweep
All phase files checked after propagation. No stale terms, no contradictions across phases. `fileGradingResponseSchema` and `fullTestGradingSubmitResponseSchema` inherit new fields automatically — no phase needs to handle them explicitly. Consistency: ✓

### Session 2 — 2026-07-01
**Trigger:** Post-implementation status sync
**Scope:** Plan metadata, phase status, validation log

#### Completed
- [x] Phase 1 contract schema extension
- [x] Phase 3 frontend components
- [x] Phase 4 tests

#### Verification
- `pnpm --filter @writebuddy/api test:grading` passed, 25 tests
- `pnpm typecheck` passed
- `pnpm run check` passed
- `git diff --check` passed
- Browser smoke on `/results` confirmed enriched sections render when data is present

#### Blocked at that time
- Phase 2 prompt builder update was still blocked by `260630-1429-grading-calibration-improvement`
- No prompt/token-cap change was merged in Session 2

### Session 3 — 2026-07-01
**Trigger:** Actual test missing `Phân tích từng đoạn văn`
**Scope:** Root-cause debug + prompt fix

#### Completed
- [x] Reproduced missing prompt contract with red regression test: system prompt lacked `"paragraphFeedback"`.
- [x] Updated `grading-prompt-builder.ts` to request `subCriteria` and `paragraphFeedback`.
- [x] Increased grading completion cap to 8000.
- [x] Removed shallow feedback word caps from prompt.

#### Verification
- `pnpm --filter @writebuddy/api test:grading` passed, 26 tests.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm --filter @writebuddy/web typecheck` passed.
- `pnpm run check` passed.
- `git diff --check` passed.

#### Remaining
- Live OpenAI response still needs manual verification for `subCriteria` on all 4 criteria and >=2 `paragraphFeedback` entries.

### Session 4 — 2026-07-02
**Trigger:** Phase 2 completion review found missing prompt precision and pending live verification
**Scope:** Prompt tightening, regression tests, live smoke, plan close-out

#### Completed
- [x] Added literal `=== SUB-CRITERIA KEYS ===` section to the grading prompt.
- [x] Tightened strengths/weaknesses instructions to require straight double-quoted essay evidence in every item.
- [x] Tightened paragraph feedback quote instruction to max 30 words and added a self-check rule.
- [x] Updated regression tests in `apps/api/src/grading/grading.service.spec.ts`.
- [x] Closed Phase 2 and this parent plan after verification.

#### Verification
- `pnpm --filter @writebuddy/api test:grading` passed, 30 tests.
- `pnpm typecheck` passed.
- `pnpm run check` passed.
- `git diff --check` passed.
- Manual live smoke: `apps/api/src/grading-evals/output/grading-eval-20260702T1358-phase2-smoke.jsonl`
  - 1 row, 0 parse/schema/provider failures.
  - `subCriteria` present on all 4 criteria.
  - `paragraphFeedback` count: 4.
  - All strengths/weaknesses items include straight double-quoted essay evidence.
  - Paragraph quote word counts: 15, 12, 16, 17.

#### Remaining
- None for this plan.
