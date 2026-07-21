---
title: "Phase 1: Shared feedback contracts"
status: todo
---

# Phase 1: Shared feedback contracts

## Overview

Add Zod schemas and TypeScript types in `@writebuddy/contracts` for product-feedback request/response, with unit tests first (TDD). Reject unknown types, blank/oversized messages, and client-supplied identity/timestamps.

## Requirements

- [x] `feedbackTypeSchema`: `bug` | `improvement` | `grading_experience` | `other`
- [x] `createFeedbackRequestSchema`: `type`, `message` (trim, min 10, max 1000), optional `allowContact` (default false), optional `context` with only `path`, `locale`, `appVersion` (all optional strings with length caps)
- [x] Request schema must strip/reject client `userId`, `createdAt`, `_id`, essay fields
- [x] `createFeedbackResponseSchema`: minimal `{ id: string }` (or equivalent public id)
- [x] Export types + schemas from `packages/contracts/src/index.ts`
- [x] Unit tests cover accept/reject cases

## Related Code Files

- Create: `packages/contracts/src/feedback-contracts.ts`
- Create: `packages/contracts/test/feedback-contracts.test.ts`
- Modify: `packages/contracts/src/index.ts`

## Implementation Steps (TDD)

1. Write failing tests in `packages/contracts/test/feedback-contracts.test.ts`:
   - accepts valid payload with type + message ≥10 chars
   - trims message
   - rejects message <10 or >1000
   - rejects unknown type
   - rejects/strips unknown keys that would inject identity if using `.strict()` on nested objects as appropriate
   - context allows only path/locale/appVersion
2. Implement `feedback-contracts.ts` to satisfy tests.
3. Re-export from `index.ts`.
4. Run `pnpm --filter @writebuddy/contracts test` and `typecheck`.

## Schema sketch

```ts
export const feedbackTypeSchema = z.enum([
  'bug',
  'improvement',
  'grading_experience',
  'other',
])

export const feedbackContextSchema = z.object({
  path: z.string().trim().min(1).max(500).optional(),
  locale: z.string().trim().min(1).max(32).optional(),
  appVersion: z.string().trim().min(1).max(64).optional(),
}).strict()

export const createFeedbackRequestSchema = z.object({
  type: feedbackTypeSchema,
  message: z.string().trim().min(10).max(1000),
  allowContact: z.boolean().optional().default(false),
  context: feedbackContextSchema.optional(),
}).strict()

export const createFeedbackResponseSchema = z.object({
  id: z.string().min(1),
}).strict()
```

## Todo

- [x] Failing contract tests
- [x] Implement schemas + types
- [x] Export from package index
- [x] Contracts tests + typecheck green

## Success Criteria

- [x] Contract tests pass
- [x] No client identity/timestamp fields accepted in request schema
- [x] Types available to api and web workspaces after contracts build

## Risk Assessment

Low. Follow existing `shared-submission-contracts` patterns. Match `createShareCommentSchema` (non-strict body; trim/min/max validation). Do not declare `userId`/`createdAt` on the request schema. Server must ignore unknown keys and always set identity/timestamps itself.

<!-- Updated: Red Team Session 1 - non-strict request schema consistency -->
