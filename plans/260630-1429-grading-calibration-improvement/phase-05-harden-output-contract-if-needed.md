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

Only run this phase if Phase 4 shows parse/schema/finish failures, quote alignment regression, or output shape instability. Current baseline has 0 failures, so this is not the first improvement lever.

Validation decision: Structured Outputs are conditional. They are not mandatory before accepting prompt calibration if Phase 4 keeps reliability and quote alignment clean.

## Key Insights

- JSON mode works in the current run.
- Structured output may still be useful before production hardening.
- It should not be mixed with prompt calibration unless the eval shows output reliability issues.

## Requirements

<!-- Updated: Validation Session 1 - Structured Outputs conditional policy confirmed -->

- Functional: keep response contract compatible with web/API consumers.
- Functional: update eval runner and production runtime consistently.
- Functional: skip this phase when Phase 4 has 0 provider/parse/schema failures and quote alignment stays >= 95%.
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
- [x] Verify current OpenAI structured-output API shape.
- [x] Runtime and eval helper updated consistently.
- [x] Tests/typecheck pass.
- [x] Eval gate rerun.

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

- Phase 6 records final decision.

## Open Questions

- None.
