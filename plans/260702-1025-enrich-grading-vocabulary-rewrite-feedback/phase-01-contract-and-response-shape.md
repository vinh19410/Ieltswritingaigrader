---
phase: 1
title: "Contract and response shape"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Contract and response shape

## Overview

Add optional response fields for vocabulary enhancement, on-demand full-essay rewrite, and saved-submission targeting at the shared contract boundary. This is backward-compatible: older persisted grading results and model outputs without the fields must keep validating.

## Requirements

- Functional: `GradingResponse` supports `vocabularyEnhancements` and `fullEssayRewrite`.
- Functional: `GradingResponse` exposes optional `submissionId` so result views can request an on-demand rewrite for the saved essay.
- Functional: Contracts expose a response shape for the on-demand rewrite endpoint.
- Functional: File grading, Full Test grading, and submission-history contracts inherit the new fields automatically where they already use `gradingResponseSchema`.
- Non-functional: Do not change existing `subCriteria`, `paragraphFeedback`, score, or error shapes.
- Non-functional: Keep normal essay content cap unchanged; no raw upload/file persistence changes.

## Architecture

`packages/contracts/src/grading-contracts.ts` is the shared boundary. Add a small schema beside `paragraphFeedbackSchema`, then add optional fields to `gradingResponseSchema`. Because `fileGradingResponseSchema`, `fullTestGradingSubmitResponseSchema`, and `submissionHistory` reuse that schema, the new fields flow through existing typed paths. `submissionId` is app-added metadata, not model-generated output; model output validation still uses `gradingResponseSchema.omit({ essay: true })` and accepts missing optional fields.

Suggested shape:

```ts
export const vocabularyEnhancementSchema = z.object({
  word: z.string().min(1),
  meaningVi: z.string().min(1),
  exampleSentenceWithBlank: z.string().min(1),
})

vocabularyEnhancements: z.array(vocabularyEnhancementSchema).max(10).optional(),
fullEssayRewrite: z.string().min(1).optional(),
submissionId: z.string().min(1).optional(),

export const gradingRewriteResponseSchema = z.object({
  fullEssayRewrite: z.string().min(1),
})
```

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts`
- Modify: `apps/api/src/grading/grading.service.spec.ts`
- Modify: `apps/api/src/grading/grading.controller.test.ts`
- Read: `packages/contracts/src/submission-history-contracts.ts`
- Read: `packages/contracts/src/index.ts`

## Implementation Steps

1. Add `vocabularyEnhancementSchema` and exported `VocabularyEnhancement` type.
2. Add optional `vocabularyEnhancements`, `fullEssayRewrite`, and `submissionId` to `gradingResponseSchema`.
3. Add `gradingRewriteResponseSchema` and exported response type for `POST /grading/:submissionId/rewrite`.
4. Confirm derived schemas inherit fields without duplicating schema logic.
5. Update grading schema test fixture to include vocabulary, rewrite, and submission id metadata.
6. Add tests:
   - response with both fields validates
   - response without both fields still validates
   - response with `submissionId` validates
   - invalid vocabulary item fails
   - file grading response can carry the new fields
   - rewrite endpoint response validates
7. Avoid changing `subCriteria` to labelled objects; that is Gap 5.

## Success Criteria

- [ ] Contract exports new schema/type.
- [ ] `gradingResponseSchema.safeParse` accepts valid new fields.
- [ ] Existing minimal response fixture still passes.
- [ ] Invalid vocabulary enhancement fixture fails.
- [ ] No breaking change to `GradingResult = Omit<GradingResponse, "essay">`.
- [ ] `fullEssayRewrite` remains optional because it is generated on demand.

## Risk Assessment

- Risk: optional vocabulary fields allow model omission to pass unnoticed. Mitigation: Phase 4 adds vocabulary coverage metrics for field presence/count.
- Risk: exposing `submissionId` leaks cross-user targeting if endpoint auth is weak. Mitigation: Phase 2 requires user-scoped lookup before generation or replay.
- Risk: field names drift from brainstorm. Mitigation: keep exact `vocabularyEnhancements`, `word`, `meaningVi`, `exampleSentenceWithBlank`, `fullEssayRewrite` names.

<!-- Updated: Validation Session 1 - keep new fields optional and support on-demand rewrite targeting -->
