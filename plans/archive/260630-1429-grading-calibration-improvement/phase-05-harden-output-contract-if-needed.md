---
phase: 5
title: Harden Output Contract If Needed
status: complete
priority: P2
effort: 2h
dependencies:
  - 4
---

# Phase 5: Harden Output Contract If Needed

## Context Links

- Runtime call: `apps/api/src/grading/grading.service.ts`
- Eval call helper: `apps/api/src/grading-evals/call-grading-model.ts`
- Contracts: `packages/contracts/src/grading-contracts.ts`

## Overview

Only run this phase if Phase 4 shows provider/parse/schema/finish failures, quote alignment regression, or output shape instability. The 2026-07-02 candidate triggered this phase: bounded full eval produced only 11/60 successful rows, 81.7% provider failures, and 90.9% quote alignment on successful rows. A user-authorized rerun after suspected network issues still produced only 13/60 successful rows and 78.3% provider failures. A later user-approved 60s timeout run fixed provider reliability with 60/60 successful rows. On 2026-07-02, the user accepted the Phase 4 eval result for continuation despite remaining score and quote gate failures, so response-format hardening is deferred.

Validation decision: Structured Outputs are conditional. They are not mandatory before accepting prompt calibration if Phase 4 keeps reliability and quote alignment clean.

## Key Insights

- JSON mode works in the current run.
- Structured output may still be useful before production hardening.
- It should not be mixed with prompt calibration unless the eval shows output reliability issues.
- The 25s failure was timeout/provider-heavy, not parse/schema-heavy.
- Raising the shared grading/eval OpenAI timeout to 60s fixed provider reliability for the full eval.
- Remaining blockers are score calibration, quote alignment, and teacher review, not provider reliability.

## Requirements

<!-- Updated: Validation Session 1 - Structured Outputs conditional policy confirmed -->

- Functional: keep response contract compatible with web/API consumers.
- Functional: update eval runner and production runtime consistently.
- Functional: skip this phase when Phase 4 has 0 provider/parse/schema failures and quote alignment stays >= 95%.
- Functional: for the 2026-07-02 candidate, address provider timeout reliability before retrying the full private eval.
- Non-functional: avoid new dependencies unless needed.

## Architecture

```text
shared Zod contract
  -> JSON schema adapter or explicit schema object
  -> production grading call
  -> eval call helper
  -> same validation path
```

## Related Code Files

- Modify if needed: `apps/api/src/grading/grading.service.ts`
- Modify if needed: `apps/api/src/grading-evals/call-grading-model.ts`
- Modify if needed: `packages/contracts/src/grading-contracts.ts`
- Add focused tests if API call shape changes.

## Implementation Steps

1. Confirm Phase 4 failure mode is output reliability, not scoring calibration.
2. Check current OpenAI API docs for supported structured-output syntax for the selected model.
3. Map existing grading response schema to supported response format.
4. Update production and eval call helper together.
5. Keep Zod validation after model response.
6. Re-run Phase 4 eval gate.

## Todo List

- [x] Confirm this phase is actually needed.
- [x] Diagnose whether provider failures come from prompt/output length, timeout budget, model behavior, or runner behavior.
- [x] Decide whether to shorten/split enrichment output, add incremental eval output, or change response-format strategy.
- [x] Defer current OpenAI structured-output API verification because response-format hardening is not the chosen fix.
- [x] Update runtime and eval helper consistently if call shape changes.
- [x] Run tests/typecheck after any hardening change.
- [x] Re-run Phase 4 eval gate.
- [x] Record user acceptance exception and move remaining decision work to Phase 6.

## Success Criteria

- Schema/parse reliability improves or stays at 0 failures.
- Score metrics do not regress.
- Web contract stays unchanged.

## Risk Assessment

- Risk: API shape differs by model. Mitigation: verify docs and smoke one case.
- Risk: schema hardening hides scoring issue. Mitigation: keep scoring gate mandatory.

## Security Considerations

- No raw outputs in reports.
- No API keys in docs or commands.

## Next Steps

- Continue Phase 6 teacher review using the timeout-60 candidate packet.

## Progress Notes

### 2026-07-02

- Reopened after Phase 4 candidate failed reliability gates.
- Evidence: `reports/calibrated-20260702-evidence-first/grading-eval-report.md`.
- Main failure: 81.7% provider failures; only 11/60 rows succeeded.
- User-authorized rerun evidence: `reports/calibrated-20260702-evidence-first-rerun/grading-eval-report.md`.
- Rerun main failure: 78.3% provider failures; only 13/60 rows succeeded; p95 latency stayed around 25,013 ms.
- Timeout-60 evidence: `reports/calibrated-20260702-timeout60/grading-eval-report.md`.
- Timeout-60 result: 60/60 rows succeeded, 0 provider/parse/schema failures, p95 latency 45,592 ms, max latency 57,808 ms.
- Remaining score and quote gates still fail, but the user accepted the Phase 4 eval result for continuation.
- Response-format hardening is deferred because the selected reliability fix was the shared 60s OpenAI timeout.
- Teacher review moved to Phase 6.

## Open Questions

- None.
