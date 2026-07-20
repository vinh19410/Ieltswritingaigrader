---
phase: 1
title: "Contracts, indexes, token helpers (TDD)"
status: pending
priority: P1
effort: "0.5d"
dependencies: []
---

# Phase 1: Contracts, indexes, token helpers (TDD)

## Overview

Define shared Zod contracts, Mongo index plan, and pure helpers (token generation, cursor pagination, comment validation) with failing tests first. No Nest controllers yet.

## Requirements

- Functional:
  - Contracts for owner share state, shared submission read model, comment create/update/list.
  - Token helper produces opaque URL-safe string ≥128 bits entropy.
  - Comment content: trim, reject empty, max 2000 chars.
  - Comment list reuses page/limit (`paginatedResponseSchema`), default limit 20 max 20 — **no cursor helpers**.
- Non-functional:
  - Shared DTOs must not include `ownerUserId`, `commenterUserId`, `email`, or viewer-facing `submissionId` on gradingResult.
  - Viewer grading schema must **omit** `submissionId` (not optional). Contract test: payload with `submissionId` fails or is stripped and re-parsed without key.
  - Keep contracts package export surface consistent with existing modules.

## Architecture

- New file: `packages/contracts/src/shared-submission-contracts.ts`
- Export from `packages/contracts/src/index.ts`
- Reuse pieces of `gradingResponseSchema` / essay shapes carefully; **omit** fields that would leak ownership or enable rewrite generation on the client.

### Suggested contracts (implement exactly enough)

```ts
// Owner share
shareStatusSchema = z.enum(['active', 'disabled'])
submissionShareStateSchema = z.object({
  enabled: z.boolean(),
  shareUrlPath: z.string().optional(), // e.g. /shared/<token> when enabled
  shareToken: z.string().optional(),   // only when enabled + owner
  updatedAt: z.string().optional(),
})
updateSubmissionShareSchema = z.object({ enabled: z.boolean() })

// Shared view (viewer) — no internal submissionId
sharedSubmissionSchema = z.object({
  shareToken: z.string(),
  essay: /* question + content + task + type, no userId */,
  wordCount: z.number(),
  submittedAt: z.string(), // or omit absolute time if product prefers; keep ISO for MVP parity
  gradingResult: /* same visible fields as owner result UI; include cached rewrite fields; NO submissionId */,
  // author: intentionally absent
})

// Comments
shareCommentIdentityModeSchema = z.enum(['public', 'anonymous'])
createShareCommentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  identityMode: shareCommentIdentityModeSchema,
})
updateShareCommentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  // identityMode change: optional; prefer allow content-only edit for MVP
})
shareCommentSchema = z.object({
  id: z.string(),
  content: z.string(),
  identityMode: shareCommentIdentityModeSchema,
  displayName: z.string().optional(), // only public
  avatarUrl: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  isMine: z.boolean(), // derived for current viewer; not stored
})
// list = paginatedResponseSchema(shareCommentSchema)
```

### Indexes (document here; apply in phase 2 via ensure-indexes)

- `submission_shares`: unique `shareToken`; unique `submissionId`
- `share_comments`: `{ shareId: 1, createdAt: -1 }` (page/skip sort)

## Related Code Files

- Create: `packages/contracts/src/shared-submission-contracts.ts`
- Create: `packages/contracts/src/shared-submission-contracts.test.ts` (or follow existing contracts test layout)
- Create: pure helpers colocated in API only if not pure enough for contracts — prefer contracts or `apps/api/src/shared-submissions/share-token.ts` with unit tests
- Modify: `packages/contracts/src/index.ts`
- Reference: `packages/contracts/src/submission-history-contracts.ts`, `grading-contracts.ts`

## Implementation Steps (TDD)

1. Write contract tests for parse success/fail cases (enabled share state, comment length, identity modes, shared gradingResult **rejects/omits `submissionId`**).
2. Write token helper tests (length/entropy/uniqueness sample) — pure function file ok under contracts or api.
3. Implement schemas + helpers until green.
4. Export from package index; run:
   `pnpm --filter @writebuddy/contracts build && node --import tsx --test packages/contracts/test/*.test.ts`

## Success Criteria

- [ ] Contracts exported and typecheck clean
- [ ] Unit tests cover validation edge cases (empty/oversized content, identity enum)
- [ ] Token helper ≥128 bits, URL-safe
- [ ] No implementation of Nest modules yet (or only pure helpers)

## Risk Assessment

- Over-coupling shared DTO to full `SubmissionDetail` → leaks fields. **Mitigate:** dedicated schema, omit `submissionId` on viewer grading payload + contract test.

## Tests / Validation

```bash
pnpm --filter @writebuddy/contracts build
node --import tsx --test packages/contracts/test/*.test.ts
```

Note: `@writebuddy/contracts` has no `test` script today; add optional script only if needed. Place new contract tests under `packages/contracts/test/`.

<!-- Updated: Validation Session 1 - test harness commands + contracts test path -->
