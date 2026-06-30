---
phase: 5
title: "Make Model Decision"
status: pending
priority: P1
effort: "2h"
dependencies: [4]
---

# Phase 5: Make Model Decision

## Context Links

- Roadmap says grading is not production-hardened: `docs/project-roadmap.md`
- Current grading code: `apps/api/src/grading/`
- Official docs to revisit before implementation: OpenAI Models, Evals, Structured Outputs.

## Overview

Use the eval report to choose the next step. The output is a decision record: switch model, improve prompt/schema first, use conditional escalation, or gather more data.

Current status: final decision is blocked until Phase 4 produces metrics from a private teacher-scored dataset. Interim outcome is `insufficient-data`; no production model change is allowed.

## Key Insights

- A better model is only worth switching if quality gain beats latency/cost risk.
- If schema failures dominate, Structured Outputs may beat model upgrade.
- If only high-band essays benefit, conditional escalation can be cheaper than global default change.

## Requirements

- Functional: produce a concise decision report and update the next implementation plan if needed.
- Non-functional: decision must cite metrics, not vibes.
- Acceptance: user can approve a concrete next plan after reading one report.

## Architecture

Decision tree:

```text
Did candidate improve score + feedback materially?
  No -> keep model, improve prompt/schema/data.
  Yes -> is latency/cost acceptable for sync API?
    No -> conditional escalation or async queue plan.
    Yes -> plan narrow production model switch.
Are failures mostly JSON/schema/quote alignment?
  Yes -> plan Structured Outputs + stricter quote extraction before model switch.
Is dataset under 20 cases or missing teacher labels?
  Yes -> no switch; collect more eval data.
```

Default gate proposal:

| Gate | Switch threshold |
| --- | --- |
| Score | overall MAE improves >= 0.15 band or within-0.5 improves >= 10 percentage points |
| Criteria | no criterion MAE worsens by > 0.10 band |
| Feedback | blind human review prefers candidate >= 60% of sampled pairs, if review exists |
| Reliability | parse/schema failure <= baseline and < 2% |
| Latency | p95 stays below current sync timeout budget or a queue plan is accepted |
| Cost | cost/request stays within user-approved budget |

## Related Code Files

- Create: `plans/260630-1117-grading-eval-first-ab-model-decision/reports/model-decision-report.md`
- Optional follow-up plan if approved:
  - model switch: `apps/api/src/grading/grading.service.ts`, `apps/api/.env.example`, deployment env docs.
  - schema hardening: `apps/api/src/grading/grading.service.ts`, `packages/contracts/src/grading-contracts.ts`.
  - prompt improvement: `apps/api/src/grading/grading-prompt-builder.ts`, focused tests.
  - escalation path: grading service config + cost controls.

## Implementation Steps

1. Read Phase 4 metrics report and verify sample size.
2. Apply decision gates without changing thresholds after seeing results.
3. Classify outcome:
   - `switch-default-model`;
   - `keep-current-model`;
   - `prompt-schema-first`;
   - `conditional-escalation`;
   - `insufficient-data`.
4. Write `model-decision-report.md` with:
   - recommendation;
   - evidence table;
   - rejected options;
   - cost/latency impact;
   - implementation scope for next plan.
5. If switching model is recommended, create a separate narrow plan. Do not combine decision and production switch.
6. If prompt/schema is recommended, create a separate hardening plan with eval regression gate.
7. Update `docs/project-roadmap.md` only after a real implementation decision is approved.

## Todo List

- [ ] Decision gates applied.
- [ ] Decision report written.
- [ ] Follow-up plan path identified or marked not needed.
- [ ] Unresolved questions listed at report end.

## Success Criteria

- [ ] Decision is traceable to metrics from Phase 4.
- [x] No production model change occurs in this plan.
- [ ] Next step is concrete enough for `/ck:plan` or `/ck:cook`.
- [ ] User can reject or approve recommendation without reading raw outputs.

## Risk Assessment

- Risk: threshold gaming. Mitigation: thresholds defined before full run.
- Risk: business pressure to switch despite weak data. Mitigation: report rejected options and evidence.
- Risk: high-quality model too slow for current sync endpoint. Mitigation: recommend escalation/queue instead of global switch.

## Security Considerations

- Decision report must avoid raw learner text.
- Any follow-up deployment plan must treat model env and API keys as operator-managed secrets.

## Next Steps

- If user approves recommendation, create the specific follow-up plan.
- If data is insufficient, expand gold set and rerun only after new cases are added.
