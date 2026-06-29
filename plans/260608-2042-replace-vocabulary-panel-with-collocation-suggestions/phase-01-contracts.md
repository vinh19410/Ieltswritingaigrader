---
phase: 1
title: "Contracts"
status: pending
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Contracts

## Overview

Add Zod schemas and TypeScript types for the collocation suggestions API response to `packages/contracts`. These types are shared between API and web.

## Requirements

- Functional: Define `CollocationGroup` (category + items[]), `CollocationSuggestionsResponse` (questionId + groups + generatedAt)
- Non-functional: Consistent with existing contract patterns (Zod schema → inferred type, named exports)

## Architecture

New file `collocation-contracts.ts`, exported from `index.ts`. Mirrors `vocabulary-contracts.ts` and `WritingGuideResponse` shapes.

```ts
// collocation-contracts.ts
export const collocationGroupSchema = z.object({
  category: z.string(),   // e.g. "Mô tả xu hướng"
  items: z.array(z.string()),
})
export type CollocationGroup = z.infer<typeof collocationGroupSchema>

export const collocationSuggestionsResponseSchema = z.object({
  questionId: z.string(),
  groups: z.array(collocationGroupSchema),
  generatedAt: z.string(),
})
export type CollocationSuggestionsResponse = z.infer<typeof collocationSuggestionsResponseSchema>
```

## Related Code Files

- Create: `packages/contracts/src/collocation-contracts.ts`
- Modify: `packages/contracts/src/index.ts`

## Implementation Steps

1. Create `packages/contracts/src/collocation-contracts.ts` with schemas above
2. Add named export in `packages/contracts/src/index.ts`:
   `export * from './collocation-contracts'`
3. Run `pnpm typecheck` from repo root to verify no type errors

## Success Criteria

- [ ] `CollocationGroup` and `CollocationSuggestionsResponse` types exported from `@writebuddy/contracts`
- [ ] `pnpm typecheck` passes

## Risk Assessment

Low — additive change only, no existing types modified.
