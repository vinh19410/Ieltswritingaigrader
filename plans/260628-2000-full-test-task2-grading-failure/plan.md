# Full Test Task 2 Grading Failure

## Context Links

- API controller: `apps/api/src/grading/grading.controller.ts`
- API service: `apps/api/src/grading/grading.service.ts`
- Prompt builder: `apps/api/src/grading/grading-prompt-builder.ts`
- Full Test UI: `apps/web/src/app/components/full-test-session.tsx`
- Contracts: `packages/contracts/src/grading-contracts.ts`

## Overview

- Priority: High
- Status: In Progress
- Goal: Reduce Full Test Task 2 partial failures caused by malformed or truncated AI grading output, and avoid misleading grading status UI.

## Key Insights

- Full Test intentionally returns `status: "partial"` when Task 2 grading fails after Task 1 succeeds.
- `gradeEssay` converts JSON parse or schema validation failure into generic grading failure.
- Grading output asks for verbose Vietnamese feedback with no output-length caps while allowing only `3072` completion tokens.
- Full Test UI shows Task 1 grading status for the full combined request.

## Requirements

- Keep the full-test partial-result contract unchanged.
- Make grading output compact enough for the configured response budget.
- Log finish reason and token context when the AI response is truncated or invalid.
- Keep frontend changes minimal and avoid user-modified result files.

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.service.ts`
- Modify: `apps/api/src/grading/grading.service.spec.ts`
- Modify: `apps/web/src/app/components/full-test-session.tsx`
- Modify docs if implementation changes shipped behavior.

## Todo List

- [x] Tighten grading prompt output length rules.
- [x] Raise grading output token budget enough for complete Task 2 JSON.
- [x] Detect and log non-stop OpenAI finish reasons before parsing.
- [x] Add focused prompt/schema regression tests.
- [x] Adjust Full Test overlay copy for combined server-side grading.
- [x] Run API build/typecheck and relevant tests.
- [x] Update changelog/roadmap if fix is implemented.
- [x] Review diff for unrelated user changes.

## Success Criteria

- API build/typecheck passes.
- Focused grading tests pass.
- Web typecheck passes after UI copy change.
- Partial Task 2 failure remains possible, but malformed/truncated output is less likely and more diagnosable.

## Open Questions

- Should Full Test eventually grade tasks through two separate client-visible job phases instead of one combined HTTP request?
