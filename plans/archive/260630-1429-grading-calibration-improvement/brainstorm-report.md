---
date: 2026-06-30
topic: grading calibration improvement
source_report: ../260630-1117-grading-eval-first-ab-model-decision/reports/grading-eval-report.md
---

# Grading Calibration Brainstorm

## Codebase Context

- Product: WriteBuddy IELTS Writing grader, pnpm/Turborepo, NestJS API, React/Vite web.
- Grading runtime: `apps/api/src/grading/grading.service.ts` calls OpenAI Chat Completions with JSON mode and validates with shared Zod contracts.
- Prompt source: `apps/api/src/grading/grading-prompt-builder.ts` already contains strict IELTS descriptors and conservative scoring rules.
- Eval harness: `apps/api/src/grading-evals/` runs offline model/prompt comparisons and writes scrubbed reports.
- Current decision: keep `gpt-4o-mini`; `gpt-5.4-mini` was faster but less accurate and costlier.

## Baseline Evidence

Source: `plans/260630-1117-grading-eval-first-ab-model-decision/reports/grading-eval-details.json`

| Metric | `gpt-4o-mini` baseline |
| --- | ---: |
| Cases | 20 |
| Overall MAE | 0.625 |
| Within 0.5 overall | 65.0% |
| Low/mid band MAE, target < 7 | 0.31 |
| High band MAE, target >= 7 | 1.21 |
| High band within 0.5 | 0/7 |
| Under-scored cases | 15/20 |
| Over-scored cases | 0/20 |
| Worst criterion MAEs | Coherence/Cohesion 0.975, Grammar 0.975 |
| Provider/parse/schema failures | 0% |

## Problem Statement

The current grader is useful for band 5.5-6.5 essays but too harsh for teacher-scored band 7-8 essays. The main quality gap is calibration, not model access or schema reliability.

## Brainstormed Options

### Option A: Switch model

Rejected for now.

Pros:
- Could reduce latency if another model behaves like `gpt-5.4-mini`.
- Simple config change if it wins.

Cons:
- Tested candidate worsened accuracy: MAE 1.00 vs 0.63.
- Candidate cost was about 8x local estimate.
- Does not explain high-band under-scoring pattern.

### Option B: Prompt calibration pass

Recommended first.

Pros:
- Directly targets observed failure: consistent under-scoring.
- Lowest implementation risk; prompt source is isolated.
- Reuses existing eval harness as regression gate.

Cons:
- Easy to over-correct and inflate low/mid bands.
- Needs careful case-level audit before changing wording.

### Option C: Structured Outputs / stricter schema

Secondary.

Pros:
- Better contract enforcement than JSON mode.
- Useful before production hardening and future model experiments.

Cons:
- Current run has 0 parse/schema failures, so this will not fix scoring MAE first.
- May require API surface changes in both runtime and eval helper.

### Option D: Expand gold dataset

Required before final calibration decision.

Pros:
- More confidence, especially for band 7-8 and Task 1 charts/maps.
- Reduces risk of overfitting 20 cases.

Cons:
- Slower; does not use the evidence already available.
- Needs teacher labels and redaction discipline.

### Option E: Conditional second-pass expert grader

Later option.

Pros:
- Could improve high-band or uncertain essays without paying higher cost for all requests.
- Good fit if only a subset is hard.

Cons:
- More latency, cost, and product complexity.
- Needs confidence/uncertainty signal first.

## Recommendation

Run a narrow prompt calibration improvement plan:

1. Audit high-band under-scoring cases.
2. Add 10 more high-band teacher-scored cases.
3. Re-run an expanded `gpt-4o-mini --repeat 2` baseline before prompt edits.
4. Adjust calibration rules to stop blanket conservative capping.
5. Re-run eval against the same expanded private set with `gpt-4o-mini --repeat 2`.
6. Add IELTS teacher review for sampled feedback quality.
7. Accept only if high-band accuracy improves without inflating low/mid bands.
8. Consider Structured Outputs after scoring quality moves or if reliability fails in future runs.

## Success Metrics

| Gate | Target |
| --- | --- |
| Dataset | >= 30 cases with 10 added high-band cases |
| Acceptance repeat | `--repeat 2` |
| Overall MAE | <= 0.50 |
| Within 0.5 overall | >= 75% |
| High-band MAE, target >= 7 | <= 0.75 |
| Low/mid MAE, target < 7 | <= 0.40 |
| Over-score risk | no case over-scored by > 1.0 band |
| Schema reliability | provider/parse/schema failure <= baseline |
| Quote alignment | >= 95% |
| Human feedback review | IELTS teacher sees no feedback quality regression |
| Latency/cost | no material regression without explicit approval |

## Risks

- Prompt over-corrects and inflates band 5.5-6.5 essays.
- Case set has too few high-band examples; improvement may be noisy.
- Teacher labels may be inconsistent across sources.
- Human feedback usefulness can diverge from band accuracy.

## Decisions

- Add 10 high-band cases before final decision.
- Balance the added high-band cases across Task 1 and Task 2.
- Require `--repeat 2` for acceptance.
- IELTS teacher will review sampled feedback quality.
- User is the final approver for mixed metrics/review outcomes.

## Open Questions

- None.
