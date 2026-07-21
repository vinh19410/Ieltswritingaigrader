---
phase: 2
title: "Prompt And Error Normalization"
status: completed
priority: P2
dependencies: [1]
effort: "medium"
---

# Phase 2: Prompt And Error Normalization

## Context Links

- Prompt module: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/`
- Grading service: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts`
- Quote alignment: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-error-quote-alignment.ts`
- Grading tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.spec.ts`

## Overview

Make inline error output cleaner and more actionable: prompt asks for full-sentence contextual corrections, and backend removes duplicate aligned essay spans across categories/criteria before persisting or returning grading results.

## Requirements

- Functional: prompt schema examples describe `correction` as a complete corrected sentence with enough original context.
- Functional: identical aligned essay spans appear at most once across all `errors[].examples`.
- Functional: dedupe runs after quote alignment, because raw AI quote variants may normalize to the same essay span.
- Functional: dedupe preserves first valid example, including criterion, guidance, and suggestions.
- Non-functional: no semantic sentence validator that rejects valid AI output due to punctuation or language edge cases.

## Architecture

```text
AI grading JSON -> Zod validation -> alignGrammarErrorsToEssay()
  -> dedupeAlignedGrammarErrors()
  -> persist normalized errors -> return normalized errors
```

Normalization key should be stable: NFKC, trim, collapse whitespace, lowercase. The helper should drop empty categories and set category `count` to displayed examples count after dedupe.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts` — call deterministic normalization after alignment.
- Create or modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-error-normalization.ts` — small API-local helper if keeping logic out of service improves clarity.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.spec.ts` — prompt and dedupe tests.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/` prompt module — correction wording and JSON example.

## Implementation Steps

### Tests Before

1. Add prompt-module test asserting the prompt says correction must be a complete sentence with context and no longer uses `"<corrected phrase>"`.
2. Add normalization test with duplicate examples across different categories/criteria that align to the same essay span; expect only one displayed example.
3. Add persistence/service test, if existing fake service setup allows, proving stored `grading_results.errors` is normalized.

### Refactor

4. Update error rules and JSON skeleton:
   - `correction`: complete corrected sentence, keep original idea, include enough surrounding context;
   - `text`: still exact contiguous quote from essay;
   - do not ask model for isolated fixed phrase.
5. Implement `dedupeAlignedGrammarErrors(errors)` API-local helper or service-private function.
6. In `grading.service.ts`, replace current `errors: alignGrammarErrorsToEssay(...)` with align then dedupe.
7. Keep function pure and deterministic for easy tests.

### Tests After

8. Add edge cases:
   - duplicate casing/spacing collapses;
   - same category duplicate removed;
   - different criterion duplicate removed;
   - unrelated repeated text in different actual essay positions remains allowed only if aligned text differs by selected span.
9. Run API grading tests.

### Regression Gate

```bash
pnpm --filter @writebuddy/api test:grading
pnpm --filter @writebuddy/api typecheck
```

## Success Criteria

- [x] Prompt examples require sentence-level contextual correction.
- [x] Backend drops repeated aligned error spans across all criteria/categories.
- [x] Persisted and returned errors are both normalized.
- [x] Category counts match displayed examples after dedupe.
- [x] No contract-breaking field changes to existing `GrammarError` shape.

## Risk Assessment

- Risk: first duplicate may not be the best criterion. Mitigation: prompt already instructs most-direct criterion; deterministic layer is a guardrail, not a classifier.
- Risk: over-dedupe when same short text appears in multiple contexts. Mitigation: dedupe after alignment on selected displayed span; keep enough-signal quote alignment behavior unchanged.
- Risk: correction shape is semantic. Mitigation: prompt/test wording enforces expectation without fragile runtime rejection.

## Security Considerations

- No new external calls.
- Avoid logging raw essay spans beyond existing test fixtures.
