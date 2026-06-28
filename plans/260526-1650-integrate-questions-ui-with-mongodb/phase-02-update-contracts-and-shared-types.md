---
phase: 2
title: Update contracts and shared types
status: completed
priority: P1
effort: 1h
dependencies:
  - 1
---

# Phase 2: Update contracts and shared types

## Overview

Define shared API response types in `packages/contracts` so both API and web app use the same shape. Align the `WritingQuestion` interface with MongoDB document fields.

## Requirements

- The shared type must include `imageUrl` (critical for Task 1 visual questions)
- Must support deriving `typeLabel` and `taskLabel` on the frontend
- Keep backward compat with existing `WritingQuestion` usage in web app

## Architecture

MongoDB document → API response (subset) → Frontend type

**API response shape per item:**
```ts
{
  id: string          // MongoDB _id as string
  task: "task1" | "task2"
  type: string        // "bar chart", "line graph", "map", "mixed", "pie chart", "process", "table"
  title: string
  prompt: string
  imageUrl?: string
  sourceUrl?: string
  tags: string[]
}
```

## Related Code Files

- Modify: `packages/contracts/src/index.ts`
- Create: `packages/contracts/src/writing-question-contracts.ts`
- Modify: `apps/web/src/app/components/writing-questions.ts` (update interface)

## Implementation Steps

1. Create `packages/contracts/src/writing-question-contracts.ts`:
   - Export `WritingQuestionResponse` schema (zod) and type
   - Export `WritingQuestionsListResponse` schema: `{ items: WritingQuestionResponse[], total: number }`
   - Export `TYPE_LABEL_MAP` for deriving display labels from `type` values
2. Export from `packages/contracts/src/index.ts`
3. Update `apps/web/src/app/components/writing-questions.ts`:
   - Add `imageUrl?: string` and `sourceUrl?: string` to `WritingQuestion` interface
   - Add `tags?: string[]`
   - Keep `taskLabel` and `typeLabel` as derived fields (computed in UI, not stored)

## Type Mapping (type → typeLabel)

| MongoDB `type` | Display `typeLabel` |
|---|---|
| bar chart | Bar Chart |
| line graph | Line Graph |
| pie chart | Pie Chart |
| table | Table |
| map | Map |
| process | Process |
| mixed | Mixed |
| unknown | Other |

## Success Criteria

- [ ] Contracts package exports `WritingQuestionResponse` type
- [ ] Web app `WritingQuestion` interface includes `imageUrl`
- [ ] `TYPE_LABEL_MAP` covers all crawled types
- [ ] `pnpm run typecheck` passes
