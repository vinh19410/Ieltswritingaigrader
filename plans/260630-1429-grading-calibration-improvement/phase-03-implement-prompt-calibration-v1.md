---
phase: 3
title: Implement Prompt Calibration V1
status: completed
priority: P1
effort: 3h
dependencies:
  - 1
  - 2
---

# Phase 3: Implement Prompt Calibration V1

## Context Links

- Audit from Phase 1: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-error-audit.md`
- Expanded dataset summary: `plans/260630-1429-grading-calibration-improvement/reports/expanded-dataset-summary.md`
- Expanded baseline report: `plans/260630-1429-grading-calibration-improvement/reports/baseline/grading-eval-report.md`
- Expanded baseline details: `plans/260630-1429-grading-calibration-improvement/reports/baseline/grading-eval-details.json`
- Prompt builder: `apps/api/src/grading/grading-prompt-builder.ts`
- Existing grading tests: `apps/api/src/grading/grading.service.spec.ts`
- Eval tests: `apps/api/src/grading-evals/*.test.ts`

## Overview

Make a narrow prompt-only calibration change. Goal: reduce high-band under-scoring without weakening low/mid guardrails or changing runtime behavior.

Current baseline to beat:

| Metric | Baseline |
| --- | ---: |
| Cases | 30 |
| Requests | 60 |
| Overall MAE | 0.74 |
| Within 0.5 | 50.0% |
| High-band MAE | 1.06 |
| Low/mid MAE | 0.33 |
| Provider/parse/schema failures | 0 |
| Quote alignment | 95.0% |

## Key Insights

- Current prompt repeatedly says score conservatively and "Most essays are band 5.5-6.5".
- That helps low/mid bands, but likely biases high-band essays downward.
- Best edit is not "be generous"; it is "do not cap high-band evidence solely because minor errors exist".
- High-band misses are concentrated in Coherence & Cohesion and Grammatical Range & Accuracy.
- Output reliability is already clean, so schema hardening is not part of this phase.
- Keep examiner-only framing; do not add Vietnam learner profile language to the grading prompt.

## Requirements

<!-- Updated: Validation Session 1 - constrained prompt edit confirmed -->

- Functional: edit existing prompt source directly.
- Functional: edit only `SCORING_CALIBRATION_RULES` plus the final reminder line if needed for consistency.
- Functional: do not add exact replacement prompt text to the plan before implementation; follow the constrained checklist and candidate shape.
- Functional: keep JSON response shape unchanged.
- Functional: preserve Vietnamese feedback requirement.
- Functional: keep exact quote requirement for grammar/vocabulary errors.
- Functional: keep official descriptor blocks intact.
- Non-functional: no model switch, no token budget change, no API schema change.
- Non-functional: no private case content copied into code, comments, or reports.

## Architecture

Prompt calibration should turn the current low/mid prior into evidence-first scoring:

```text
official descriptors
  -> evidence-first criterion score
  -> high-band positive evidence check
  -> conditional caps by frequency/severity
  -> low/mid guardrails for weak essays
  -> same JSON/Vietnamese/quote output contract
```

### Candidate Prompt Shape

Replace the current calibration block with rules in this order:

1. Evidence-first scoring.
   - Score each criterion from descriptor evidence.
   - Do not assume a default 5.5-6.5 band.
   - Do not award higher bands without clear descriptor evidence.
2. High-band evidence checks.
   - Task 1: clear overview, selected key features, appropriate details.
   - Task 2: clear position, developed ideas, relevant support.
   - Shared: clear progression, flexible vocabulary, controlled complex structures.
3. Conditional caps.
   - GRA <= 6.5 only when errors are frequent, systematic, or reduce control.
   - CC <= 6.5 only when progression breaks, paragraphing is weak, or cohesion is mechanical.
   - LR <= 6.5 only when range is limited, repetition dominates, or lexical errors impede precision.
   - TR/TA <= 6.5 only when key requirements are missing, response is underdeveloped, or support/key features are weak.
4. Low/mid guardrails.
   - Keep band 6 or below signals for underdeveloped ideas, repetitive vocabulary, mechanical cohesion, and error-dense grammar.
   - Keep conservative scoring for truly borderline evidence, but remove blanket "lower band when in doubt" language.
5. Half-band handling.
   - Use 6.5/7.5 when evidence straddles adjacent descriptors.
   - Prefer the lower half-band only when the limiting weakness is recurring, not isolated.

### Text To Remove Or Soften

- "Most essays do NOT reach band 8."
- "BAND 6 IS THE TYPICAL COMPETENT LEVEL..."
- "When in doubt between two bands, award the LOWER band."
- Final reminder: "Most essays are band 5.5-6.5."

### Text To Preserve

- Official descriptor wording.
- JSON-only response instruction.
- Vietnamese feedback instruction.
- Exact contiguous quote rule for error examples.
- Overall band average and nearest 0.5 rounding rule.

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Read only unless failing: `apps/api/src/grading/grading.service.spec.ts`
- Read/run: `apps/api/src/grading-evals/*.test.ts`
- Do not modify: `apps/api/src/grading/grading.service.ts`
- Do not modify: `apps/api/src/grading-evals/call-grading-model.ts`
- Do not modify: `packages/contracts/src/grading-contracts.ts`

## Implementation Steps

1. Confirm baseline is the expanded 30-case run:
   - report path: `plans/260630-1429-grading-calibration-improvement/reports/baseline/grading-eval-report.md`;
   - run path: `apps/api/src/grading-evals/output/grading-eval-20260630T091041.jsonl`.
2. Open `apps/api/src/grading/grading-prompt-builder.ts`.
3. Edit only `SCORING_CALIBRATION_RULES` first.
4. If the final `REMEMBER:` line contradicts the new calibration block, update that one line too.
5. Keep all descriptor constants unchanged.
6. Keep the JSON response contract block unchanged.
7. Keep Vietnamese feedback and quote-alignment rules unchanged.
8. Run a diff check:
   ```bash
   git diff -- apps/api/src/grading/grading-prompt-builder.ts
   ```
9. Reject the edit before tests if the diff touches runtime calls, model names, schemas, or eval case data.
10. Run eval unit tests:
    ```bash
    pnpm --filter @writebuddy/api test:grading-evals
    ```
11. Run API typecheck:
    ```bash
    pnpm --filter @writebuddy/api typecheck
    ```
12. If tests fail only because of prompt text expectations, update the smallest relevant assertion. Otherwise fix root cause.
13. Stop after compile/test checks. Phase 4 owns paid eval and scoring.

## Review Checklist Before Phase 4

- [x] Diff modifies `apps/api/src/grading/grading-prompt-builder.ts` only, unless tests truly require assertion updates.
- [x] No model name changed.
- [x] No OpenAI call options changed during prompt-only phase.
- [x] No response schema changed during prompt-only phase.
- [x] No fixture or raw essay text changed.
- [x] Prompt has no blanket low-band prior.
- [x] Prompt still blocks unsupported high scores.
- [x] Low/mid cap signals remain explicit.
- [x] Exact quote instructions remain intact.
- [x] Feedback language remains Vietnamese.

## Todo List

- [x] Baseline metrics reviewed.
- [x] Calibration wording updated and locally accepted for Phase 4 eval.
- [x] Final conservative reminder aligned with evidence-first scoring.
- [x] JSON output format unchanged.
- [x] Exact quote instruction preserved and later strengthened after quote gate regression.
- [x] Tests pass.
- [x] Typecheck passes.
- [x] Diff reviewed for scope creep.
- [x] Failed candidate rolled back after quote-alignment gate failure.
- [x] Regression test added to keep stale low-band prior out of the prompt.

## Success Criteria

- Prompt remains readable and focused.
- No contract or runtime API behavior changes.
- The change is easy to revert if eval regresses.
- Implementation touches at most prompt builder and any required tests.
- Phase 4 can run without additional setup.

## Rollback Criteria

- Revert Phase 3 prompt edit if Phase 4 shows any of:
  - low/mid MAE > 0.40;
  - any over-score > 1.0 band;
  - provider/parse/schema failure above baseline;
  - quote alignment < 95%;
  - teacher review later flags feedback quality regression.

## Risk Assessment

- Risk: prompt becomes too long or contradictory. Mitigation: update only calibration block.
- Risk: low/mid bands inflate. Mitigation: Phase 4 gate blocks acceptance.
- Risk: high-band improvement comes from over-generosity. Mitigation: compare worst cases and over-score count, not only average MAE.
- Risk: prompt edit breaks quote alignment. Mitigation: do not touch quote instructions and keep Phase 4 quote gate.

## Security Considerations

- Do not embed private case content in prompt.
- Do not add plan/finding labels in code comments.
- Do not print raw essay text from ignored JSONL into reports.

## Next Steps

- Phase 4 runs the eval regression gate.

## Completion Notes

### 2026-07-02

- Implemented the next prompt-only candidate in `apps/api/src/grading/grading-prompt-builder.ts`.
- Replaced blanket low-band prior wording with evidence-first scoring, high-band evidence checks, conditional caps, low/mid guardrails, and half-band handling.
- Updated the final reminder to score from descriptor evidence and avoid capping high-band evidence for isolated slips.
- Added a regression test in `apps/api/src/grading/grading.service.spec.ts` asserting stale low-band prior text is absent.
- Local verification passed: `test:grading`, `test:grading-evals`, API typecheck, root typecheck, root check, eval dry-run.
- Live Phase 4 eval was not run because `OPENAI_API_KEY` is unset.

## Open Questions

- None.
