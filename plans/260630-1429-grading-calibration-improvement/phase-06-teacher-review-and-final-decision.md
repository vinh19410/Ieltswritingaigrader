---
phase: 6
title: Teacher Review And Final Decision
status: pending
priority: P1
effort: 3h
dependencies:
  - 4
---

# Phase 6: Teacher Review And Final Decision

## Context Links

- Expanded baseline report: `reports/baseline/grading-eval-report.md`
- Calibrated eval report: `reports/calibrated/grading-eval-report.md`
- Calibration decision: `reports/grading-calibration-decision.md`
- Human review template: `reports/calibrated/human-feedback-review-template.csv`
- Roadmap: `docs/project-roadmap.md`
- Architecture docs: `docs/system-architecture.md`

## Overview

Close the calibration loop with IELTS teacher review plus an explicit accept/reject decision and next step. Do not silently ship prompt changes just because one metric improved.

## Key Insights

- Score accuracy is necessary but not enough; feedback usefulness will be reviewed by an IELTS teacher.
- User is the final approver if metrics pass but teacher review is mixed.
- If prompt calibration fails, next likely step is more data or a different architecture, not a model switch.

## Requirements

- Functional: collect teacher review for sampled feedback.
- Functional: write a concise decision report.
- Functional: record accepted/rejected prompt change.
- Functional: list next implementation or research plan.
- Non-functional: keep report scrubbed of learner text.

## Decision Outcomes

| Outcome | Meaning | Next action |
| --- | --- | --- |
| `accept-prompt-calibration` | Gates and teacher review pass | Prepare narrow production change/release |
| `iterate-prompt` | High-band improves but guardrail fails | Refine prompt and rerun |
| `reject-prompt-change` | No material score gain | Revert prompt change |
| `expand-dataset` | Results noisy or sparse | Add 10+ cases, especially band 7-8 |
| `schema-hardening-first` | Output reliability fails | Execute Phase 5 |
| `human-review-needed` | Metrics pass but teacher review is incomplete | Finish review before accepting |
| `user-final-review` | Metrics pass but teacher review is mixed | User decides accept, iterate, or reject |

## Related Code Files

- Create: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-decision.md`
- Create: `plans/260630-1429-grading-calibration-improvement/reports/teacher-feedback-review-summary.md`
- Optional modify after accepted implementation: `docs/project-roadmap.md`
- Optional modify after accepted implementation: `docs/system-architecture.md`
- Optional create: `docs/journals/<date>-grading-calibration.md`

## Implementation Steps

1. Read Phase 4 scored report.
2. Select 5-10 sampled pairs for IELTS teacher review:
   - worst previous high-band under-scores;
   - newly improved high-band cases;
   - low/mid-band guardrail cases;
   - any over-scored cases.
3. Ask teacher to review feedback usefulness, rubric fit, and harmful over/under-scoring.
4. Summarize teacher review without raw essay text.
5. Apply gates from `plan.md` without moving thresholds.
6. If teacher review is mixed, present recommendation and trade-offs for user final approval.
7. Write decision report:
   - recommendation;
   - baseline vs candidate table;
   - teacher review summary;
   - worst cases;
   - rejected options;
   - next action;
   - open questions.
8. If prompt accepted, update docs affected by grading hardening.
9. If prompt rejected, revert prompt change and keep audit/report.
10. If teacher review blocks acceptance, iterate or expand dataset.

## Todo List

- [x] Decision report written.
- [x] Teacher review summary written.
- [x] Automated outcome explicit.
- [x] Docs impact assessed.
- [x] Open questions listed.

## Success Criteria

- User can decide next action without opening raw JSONL.
- Decision cites metrics, not vibes.
- IELTS teacher review is included or explicitly marks acceptance blocked.
- User final approval is recorded for mixed metrics/review outcomes.
- No production model switch occurs.

## Risk Assessment

- Risk: accepting weak improvement because effort was spent. Mitigation: fixed gates plus teacher review.
- Risk: docs claim production hardening too early. Mitigation: state prototype limits until shipped.

## Security Considerations

- Do not include raw essay text.
- Do not expose private fixture paths beyond existing ignored local paths.

## Next Steps

- If accepted: implement narrow release plan.
- If rejected: expand dataset or try a different calibration strategy.

## Open Questions

- None.
