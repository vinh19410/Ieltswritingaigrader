---
phase: 01
title: Update contracts (backward-compat)
status: pending
---

# Phase 01 — Update Contracts

## Context

`packages/contracts/src/grading-contracts.ts` defines all Zod schemas shared between the API and web.

Two schemas need extending:
1. `grammarErrorExampleSchema` (line 83) — add optional instructor guidance fields
2. `gradingRewriteResponseSchema` (line 142) — add optional upgraded bands + word count

All new fields must be `.optional()` so cached results without these fields remain valid.

## Files to Modify

- `packages/contracts/src/grading-contracts.ts`

## Changes

### 1. `grammarErrorExampleSchema`

Add two optional fields after `criterion`:

```ts
instructorGuidance: z.string().optional(),
ieltsSuggestion: z.string().optional(),
```

Full schema after change:
```ts
export const grammarErrorExampleSchema = z.object({
  text: z.string(),
  correction: z.string(),
  explanation: z.string(),
  criterion: inlineErrorCriterionSchema,
  instructorGuidance: z.string().optional(),
  ieltsSuggestion: z.string().optional(),
})
```

### 2. `upgradedBandsSchema` — new inline schema (no export needed)

```ts
const upgradedBandsSchema = z.object({
  taskResponse: z.number().min(4).max(9),
  coherenceCohesion: z.number().min(4).max(9),
  lexicalResource: z.number().min(4).max(9),
  grammaticalRange: z.number().min(4).max(9),
})
```

### 3. `gradingRewriteResponseSchema`

Add two optional fields:

```ts
export const gradingRewriteResponseSchema = z.object({
  fullEssayRewrite: z.string().min(1),
  topicCollocations: improvedEssayCollocationsSchema,
  upgradedBands: upgradedBandsSchema.optional(),
  wordCount: z.number().int().min(1).optional(),
})
```

## Validation

- `pnpm typecheck` must pass after this change
- Confirm `GrammarErrorExample` type now includes `instructorGuidance?: string` and `ieltsSuggestion?: string`
- Confirm `GradingRewriteResponse` type now includes `upgradedBands?` and `wordCount?`
