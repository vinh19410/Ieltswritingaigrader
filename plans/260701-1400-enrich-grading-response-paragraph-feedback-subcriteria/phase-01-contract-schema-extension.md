---
phase: 1
title: "Contract schema extension"
status: completed
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Contract Schema Extension

## Overview

Extend `packages/contracts/src/grading-contracts.ts` with two new schemas: `subCriteriaSchema` (key-value score map added to each criterion) and `paragraphFeedbackSchema` (per-paragraph quote/comment/rewrite). All new fields are **optional** to preserve backward compatibility.

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts`

## Implementation Steps

1. Read `packages/contracts/src/grading-contracts.ts` in full.

2. Add `subCriteriaSchema` after `grammarErrorSchema`:

```ts
// Flexible key-value map: sub-criterion name → score (0–10 scale, matching LexiBot)
export const subCriteriaSchema = z.record(z.string(), z.number().min(0).max(10))
export type SubCriteria = z.infer<typeof subCriteriaSchema>
```

3. Add `paragraphFeedbackSchema`:

```ts
export const paragraphFeedbackSchema = z.object({
  paragraph: z.enum(['introduction', 'overview', 'body1', 'body2', 'conclusion']),
  quote: z.string(),    // exact substring from the student essay
  comment: z.string(),  // Vietnamese feedback on this paragraph
  rewrite: z.string(),  // improved English version of the paragraph
})
export type ParagraphFeedback = z.infer<typeof paragraphFeedbackSchema>
```

4. Add `subCriteria` to `criteriaScoreSchema`:

```ts
export const criteriaScoreSchema = z.object({
  band: z.number().min(4).max(9).refine(v => v % 0.5 === 0, 'Band must be in 0.5 increments'),
  description: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  suggestions: z.array(z.string()),
  subCriteria: subCriteriaSchema.optional(),
})
```

5. Add `paragraphFeedback` to `gradingResponseSchema`:

```ts
export const gradingResponseSchema = z.object({
  overallBand: z.number().min(4).max(9).refine(v => v % 0.5 === 0, 'Band must be in 0.5 increments'),
  taskResponse: criteriaScoreSchema,
  coherenceCohesion: criteriaScoreSchema,
  lexicalResource: criteriaScoreSchema,
  grammaticalRange: criteriaScoreSchema,
  essay: essaySubmissionSchema,
  errors: z.array(grammarErrorSchema),
  paragraphFeedback: z.array(paragraphFeedbackSchema).optional(),
})
```

6. Run `pnpm typecheck` from repo root to confirm no type regressions.

## Success Criteria

- [x] `subCriteriaSchema` and `SubCriteria` exported from contracts
- [x] `paragraphFeedbackSchema` and `ParagraphFeedback` exported from contracts
- [x] `criteriaScoreSchema.subCriteria` is optional; existing valid responses still parse
- [x] `gradingResponseSchema.paragraphFeedback` is optional; existing valid responses still parse
- [x] `pnpm typecheck` passes with no new errors

## Risk Assessment

Low. All new fields use `.optional()` — no existing parse site can break. Naming collision is the only risk, caught immediately by typecheck.
