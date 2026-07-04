---
phase: 1
title: "Contracts And Data Shape"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Contracts And Data Shape

## Context Links

- Plan: [Auto Lazy Improved Essay Collocations](./plan.md)
- Brainstorm: [Auto lazy improved essay with collocation highlights](../reports/brainstorm-260704-1939-auto-improved-essay-collocation-lazy-report.md)
- Current contract: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`

## Overview

Define the lazy improved-essay response shape and the optional cached replay fields. Preserve old grading result compatibility while moving new learner vocabulary value to rewrite-derived collocations.

## Requirements

- Functional: lazy rewrite response returns `fullEssayRewrite` plus exactly 10 collocations shaped as `{ phrase, phonetic, meaningVi }`.
- Functional: cached grading results can optionally carry the same collocations for saved submission replay.
- Functional: existing old rows with only `fullEssayRewrite` or `vocabularyEnhancements` still validate where they validated before.
- Non-functional: no breaking change to normal grading, file grading, Full Test response, or submission-detail schemas.

## Architecture

Add a dedicated schema near `gradingRewriteResponseSchema`:

```ts
const improvedEssayCollocationSchema = z.object({
  phrase: z.string().min(1),
  phonetic: z.string().min(1),
  meaningVi: z.string().min(1),
})

const improvedEssayCollocationsSchema = z.array(improvedEssayCollocationSchema).length(10)
```

Then:

- `gradingRewriteResponseSchema` returns `{ fullEssayRewrite, collocations }`.
- `gradingResponseSchema` gets optional `improvedEssayCollocations` for cached replay.
- `vocabularyEnhancements` stays optional as legacy-compatible data, but new prompt/service work stops producing it.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`
- Modify as needed: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/submission-history-contracts.ts`
- Read-only reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/app-flow-store.ts`
- Read-only reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.spec.ts`

## Implementation Steps

1. Add `improvedEssayCollocationSchema`, `ImprovedEssayCollocation`, and shared `improvedEssayCollocationsSchema` in `grading-contracts.ts`.
2. Extend `gradingRewriteResponseSchema` to require `collocations: improvedEssayCollocationsSchema`.
3. Add optional `improvedEssayCollocations` to `gradingResponseSchema`.
4. Keep `vocabularyEnhancementSchema` and `vocabularyEnhancements` optional for legacy result compatibility; do not delete yet.
5. Update schema-focused tests so rewrite response rejects missing collocations, wrong item keys, and non-10-item arrays.
6. Check derived schemas: file grading, Full Test, and submission detail should inherit optional replay fields without explicit duplication.

## Success Criteria

- [ ] `gradingRewriteResponseSchema` requires exactly 10 improved-essay collocations.
- [ ] `gradingResponseSchema.omit({ essay: true })` can represent cached `improvedEssayCollocations`.
- [ ] Existing grading responses without rewrite/collocations still validate.
- [ ] Existing old saved rows with `vocabularyEnhancements` remain compatible.
- [ ] Contracts package compile passes.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Removing `vocabularyEnhancements` too early breaks old saved details or eval output parsing. | Medium | Keep schema optional; only stop new production. |
| Enforcing length 10 on cached replay rejects old rows. | Medium | Put strict length on rewrite response; keep cached field optional. |
| Naming drift between API field and UI prop. | Medium | Use one exported type from contracts and import it in API/web. |
