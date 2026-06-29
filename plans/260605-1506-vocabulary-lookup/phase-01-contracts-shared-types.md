---
phase: 1
title: "Contracts & Shared Types"
status: pending
effort: "30min"
dependencies: []
---

# Phase 1: Contracts & Shared Types

## Overview

Define Zod schemas and TypeScript types for vocabulary lookup request/response in `packages/contracts`. These are consumed by both API and web app.

## Requirements

- Request schema: `{ word: string (1-50 chars, trimmed), direction: 'en-vi' | 'vi-en' }`
- Response schema: structured vocabulary result with all IELTS fields
- Export from contracts package index

## Related Code Files

- Create: `packages/contracts/src/vocabulary-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (add export)

## Implementation Steps

1. Create `packages/contracts/src/vocabulary-contracts.ts` with:

```ts
import { z } from 'zod'

export const vocabularyDirectionSchema = z.enum(['en-vi', 'vi-en'])
export type VocabularyDirection = z.infer<typeof vocabularyDirectionSchema>

export const vocabularyLookupRequestSchema = z.object({
  word: z.string().min(1).max(50).transform(s => s.trim().toLowerCase()),
  direction: vocabularyDirectionSchema,
})
export type VocabularyLookupRequest = z.infer<typeof vocabularyLookupRequestSchema>

export const vocabularyResultSchema = z.object({
  word: z.string(),
  direction: vocabularyDirectionSchema,
  definition: z.string(),
  ipa: z.string(),
  partOfSpeech: z.string(),
  examples: z.array(z.string()),
  collocations: z.array(z.string()),
  bandLevel: z.string(),
  writingTips: z.string(),
  commonMistakes: z.string(),
  synonyms: z.array(z.string()),
})
export type VocabularyResult = z.infer<typeof vocabularyResultSchema>

export const vocabularyLookupResponseSchema = z.object({
  cached: z.boolean(),
  result: vocabularyResultSchema,
})
export type VocabularyLookupResponse = z.infer<typeof vocabularyLookupResponseSchema>
```

2. Add export to `packages/contracts/src/index.ts`:
```ts
export * from './vocabulary-contracts'
```

## Success Criteria

- [ ] Zod schemas validate correctly for valid/invalid inputs
- [ ] Types importable from `@writebuddy/contracts` in both apps
- [ ] `pnpm build` passes in contracts package
