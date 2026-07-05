---
phase: 1
title: "Contract And Prompt Schema"
status: completed
priority: P1
dependencies: []
effort: "2h"
---

# Phase 1: Contract And Prompt Schema

## Overview

Add a first-class criterion enum to inline error examples and make the grading prompt require it for every new model-generated inline error. This phase is contract-first: tests should fail before the schema/prompt changes and pass after.

<!-- Updated: Validation Session 1 - keep new AI output strict and handle legacy rows outside the new schema contract -->

## Requirements

- Functional: `errors[].examples[]` can carry exactly one criterion from `taskResponse`, `coherenceCohesion`, `lexicalResource`, `grammaticalRange`.
- Functional: new AI output examples must include `criterion`; old persisted examples without it must not crash the web UI later.
- Functional: do not make `criterion` optional in `grammarErrorExampleSchema`; legacy tolerance belongs at replay/UI boundaries.
- Functional: prompt JSON sample and prose both instruct the model to return criterion per error example.
- Non-functional: preserve existing quote rules, feedback language, sub-criteria, paragraph feedback, vocabulary enhancements, and rewrite behavior.

## Architecture

```text
grammarErrorExampleSchema
  + criterion enum
  -> gradingResponseSchema
  -> file/full-test/submission schemas inherit field

buildGradingPrompt
  -> inline error prose includes criterion assignment rules
  -> JSON sample includes criterion
  -> tests verify prompt contract
```

Recommended contract shape:

```ts
export const inlineErrorCriterionSchema = z.enum([
  "taskResponse",
  "coherenceCohesion",
  "lexicalResource",
  "grammaticalRange",
]);
```

Use `taskResponse` for both Task 1 Task Achievement and Task 2 Task Response at the data layer; labels can differ in UI.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.spec.ts`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-error-quote-alignment.ts`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/submission-history-contracts.ts`

## Implementation Steps

1. Tests Before:
   - In `grading.service.spec.ts`, update or add schema tests that prove an error example without `criterion` fails new-response validation.
   - Add a positive schema case with one example for each criterion.
   - Add prompt regression assertions that the system prompt includes `"criterion"` in the inline error example shape and names all four allowed values.
2. Add `inlineErrorCriterionSchema` and exported type in `grading-contracts.ts`.
3. Add `criterion: inlineErrorCriterionSchema` to `grammarErrorExampleSchema`.
4. Update the prompt builder inline error instruction block:
   - Example shape is `{"text", "correction", "explanation", "criterion"}`.
   - Criterion must be the IELTS scoring criterion most directly affected by the error.
   - Vocabulary/word choice -> `lexicalResource`.
   - Grammar/sentence control -> `grammaticalRange`.
   - Linking/order/reference/cohesion -> `coherenceCohesion`.
   - Task relevance, missing response, overgeneralized or unsupported content -> `taskResponse`.
5. Update prompt JSON sample to include `"criterion": "grammaticalRange"` or another concrete allowed value.
6. Tests After:
   - Run focused API grading tests.
   - Build contracts if available.
7. Regression Gate:
   - `pnpm --filter @writebuddy/api test:grading`
   - `pnpm --filter @writebuddy/contracts build`

## Success Criteria

- [ ] Schema exports `inlineErrorCriterionSchema` and inferred type.
- [ ] New `gradingResponseSchema` rejects model output examples missing `criterion`.
- [ ] Positive schema coverage accepts all four criteria.
- [ ] Prompt contains a criterion field in prose and JSON example.
- [ ] Quote, paragraph feedback, vocabulary enhancement, and rewrite instructions remain intact.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Making `criterion` required breaks legacy saved detail validation | Old DB rows may lack criterion | Keep new AI output strict. Submission detail uses `gradingResponseSchema.omit({ essay: true })` in contracts; later UI phase should handle legacy data defensively if API returns it. If runtime parsing proves strict, add legacy normalization at replay boundary, not loose AI schema. |
| Model overuses `grammaticalRange` | Criterion counts become misleading | Prompt explicitly maps non-grammar cases to other criteria. |
| Prompt token creep | Higher cost/latency | Keep instructions concise; no new large examples. |
