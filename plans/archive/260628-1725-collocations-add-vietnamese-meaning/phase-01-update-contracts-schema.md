---
phase: 1
title: "Update contracts schema"
status: completed
priority: P1
dependencies: []
---

# Phase 1: Update contracts schema

## Overview

Change `CollocationGroup.items` from `string[]` to `CollocationItem[]` where `CollocationItem = { phrase: string; meaning: string }`. This is the single source of truth consumed by both API and web.

## Related Code Files

- Modify: `packages/contracts/src/collocation-contracts.ts`

## Implementation Steps

1. Add `collocationItemSchema` with `phrase` (string) and `meaning` (string) fields.
2. Replace `items: z.array(z.string())` in `collocationGroupSchema` with `items: z.array(collocationItemSchema)`.
3. Export `CollocationItem` type.
4. Run `pnpm run typecheck` — expect type errors in API and web that will be fixed in phases 2–3.

```ts
// packages/contracts/src/collocation-contracts.ts
export const collocationItemSchema = z.object({
  phrase: z.string(),
  meaning: z.string(),
})
export type CollocationItem = z.infer<typeof collocationItemSchema>

export const collocationGroupSchema = z.object({
  category: z.string(),
  items: z.array(collocationItemSchema),   // was z.array(z.string())
})
```

## Success Criteria

- [x] `CollocationItem` type exported from contracts
- [x] `CollocationGroup.items` is `CollocationItem[]`
- [x] Package builds without errors (`pnpm --filter @writebuddy/contracts build` or typecheck)
