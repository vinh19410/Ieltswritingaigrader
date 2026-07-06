---
phase: 2
title: "Contract & API"
status: pending
priority: P1
dependencies: [1]
---

# Phase 2: Contract & API

## Overview

Update Zod schemas in `packages/contracts` to match the new prompt output shape from Phase 1. Update the grading service and rewrite service to validate and pass the new shapes through. Update TypeScript types consumed by the frontend.

## Requirements

### New `criteriaScore` sub-shapes

**Strength item** (replacing `z.string()` in `strengths` array):
```ts
export const strengthItemSchema = z.object({
  text: z.string(),
  canUpgradeFurther: z.boolean(),
  upgradeHint: z.string(), // empty string when canUpgradeFurther is false
})
export type StrengthItem = z.infer<typeof strengthItemSchema>
```

**Suggestion item** (replacing `z.string()` in `suggestions` array):
```ts
export const suggestionItemSchema = z.object({
  problem: z.string(),
  fix: z.string(),
  explanation: z.string(),
})
export type SuggestionItem = z.infer<typeof suggestionItemSchema>
```

**Updated `criteriaScoreSchema`:**
```ts
export const criteriaScoreSchema = z.object({
  band: z.number().min(4).max(9).refine(v => v % 0.5 === 0, 'Band must be in 0.5 increments'),
  description: z.string(),
  strengths: z.array(strengthItemSchema),
  weaknesses: z.array(z.string()), // weaknesses stay as plain strings
  suggestions: z.array(suggestionItemSchema),
  subCriteria: subCriteriaSchema.optional(),
})
```

### Rewrite contract

Rename `collocations` → `topicCollocations` in `gradingRewriteResponseSchema`:
```ts
export const gradingRewriteResponseSchema = z.object({
  fullEssayRewrite: z.string().min(1),
  topicCollocations: improvedEssayCollocationsSchema, // was: collocations
})
```

Also update `GradingRewriteResponse` type and all usages in the API and web.

### Impact surface

Contracts change affects:
- `packages/contracts/src/grading-contracts.ts` — schema definitions
- `apps/api/src/grading/grading.service.ts` — parses grading response JSON
- `apps/api/src/grading/grading-rewrite.service.ts` — parses rewrite response JSON, maps `collocations` → `topicCollocations`
- `apps/web/src/app/api-client.ts` — uses `GradingRewriteResponse` type
- `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` — renders collocations
- `apps/web/src/app/components/grading-results-score-sections.tsx` — renders strengths + suggestions

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts`
- Modify: `apps/api/src/grading/grading.service.ts` (if it maps/validates criteria shapes)
- Modify: `apps/api/src/grading/grading-rewrite.service.ts` (rename `collocations` key)
- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` (update prop name)
- Modify: `apps/web/src/app/api-client.ts` (if it references `GradingRewriteResponse` fields directly)

## Implementation Steps

1. Open `packages/contracts/src/grading-contracts.ts`.
2. Add `strengthItemSchema` and `suggestionItemSchema` above `criteriaScoreSchema`.
3. Update `criteriaScoreSchema` to use the new array item schemas.
4. Rename `collocations` → `topicCollocations` in `gradingRewriteResponseSchema` and `GradingRewriteResponse`.
5. Run `pnpm typecheck` — fix all type errors in API and web caused by schema changes.
6. In `grading-rewrite.service.ts`, update the field mapping to use `topicCollocations`.
7. In `grading-full-essay-rewrite-section.tsx`, update `data?.collocations` → `data?.topicCollocations`.
8. Run `pnpm typecheck` again to confirm zero errors.
9. Run existing unit tests: `pnpm --filter @writebuddy/api test` to confirm no regressions.

## Success Criteria

- [ ] `strengthItemSchema` and `suggestionItemSchema` exported from `grading-contracts.ts`
- [ ] `criteriaScoreSchema.strengths` is `z.array(strengthItemSchema)`
- [ ] `criteriaScoreSchema.suggestions` is `z.array(suggestionItemSchema)`
- [ ] `gradingRewriteResponseSchema` uses `topicCollocations` key
- [ ] `pnpm typecheck` passes with zero errors across all packages
- [ ] Existing API unit tests pass

## Risk Assessment

- **[VALIDATED]** Backward compat strategy: use `z.union([strengthItemSchema, z.string()])` and `z.union([suggestionItemSchema, z.string()])` in the arrays during rollout so old persisted results parse as strings. Frontend uses a type guard (`typeof item === 'string'`) to render old strings as-is, new objects with the rich layout. Tighten to strict types after old results expire.
- Rename `collocations` → `topicCollocations` touches the rewrite API response shape. The web `api-client.ts` and the rewrite section component both need updating in the same deploy.
