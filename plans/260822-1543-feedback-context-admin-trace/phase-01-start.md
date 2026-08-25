---
phase: 1
title: "Shared contracts and API persist"
status: pending
priority: P2
effort: 2h
dependencies: []
---

# Phase 1: Shared contracts and API persist

## Overview

Widen `feedbackContextSchema` in place with optional `screen` + opaque IDs. Copy the same keys in `normalizeContext`. No new endpoint, collection, index, or required field. Old Mongo docs with `{ path }` keep listing.

## Context links

- Contract: `packages/contracts/src/feedback-contracts.ts:11-16`
- Persist: `apps/api/src/feedback/feedback.service.ts:10-21,86-99`
- Controller (do not change): `apps/api/src/feedback/feedback.controller.ts:20-30` — already `createFeedbackRequestSchema.safeParse`
- Admin GET (do not change): `apps/api/src/admin/admin.controller.ts:39-51` — already `listForAdmin`
- Tests: `packages/contracts/test/feedback-contracts.test.ts`, `apps/api/src/feedback/feedback.service.test.ts`
- Predecessor (shipped): `plans/260721-1542-global-feedback-fab/`

## Requirements

- Functional:
  - Add optional `screen` enum **exactly**: `questions | custom | full_test_picker | submit | results | submissions | full_test_results | other`
  - Add optional `questionId`, `submissionId`, `fullTestSessionId`, `task1QuestionId`, `task2QuestionId` — each `z.string().trim().min(1).max(64).nullish()` (null/undefined omitted; empty after trim omitted). `.nullish()` is required: Zustand slices are `string | null` (`app-flow-store.ts:58`). `z.string().optional()` **rejects `null`** and would 400 the whole POST (`feedback.controller.ts:23-29`) because `isFeedbackFormValid` does not parse context (`feedback-form-validation.ts:8-11`).
  - Keep `path` max 500, `locale` max 32, `appVersion` max 64
  - `normalizeContext` copies **only** the allowlisted keys after Zod parse
  - Path still `split(/[?#]/)[0]`, trim, slice 500
  - Legacy create + list tests still pass (old 3-field context)
- Non-functional:
  - Do not add ObjectId regex
  - Do not persist title/prompt/essay/query/search even if present on raw input (Zod strip + service copy)
  - Do not make new fields required on `adminFeedbackItemSchema`
  - `context` object stays required on admin items (empty `{}` ok)

## Architecture

```
POST /feedback body
  → createFeedbackRequestSchema (unknown keys stripped, including nested context)
  → FeedbackService.create
  → normalizeContext copies allowlist into FeedbackDocument.context
  → insertOne Mongo `feedback`

GET /admin/feedback
  → listForAdmin maps `row.context ?? {}` (already)
  → extra optional keys pass through; missing keys stay missing
```

`adminFeedbackItemSchema.context` already reuses `feedbackContextSchema` (`feedback-contracts.ts:45`). One schema change covers POST + GET types. Controller/admin controller stay untouched.

**Callers of `createFeedbackRequestSchema` (do not "update all" — only tests + this schema):**

1. `apps/api/src/feedback/feedback.controller.ts:10,23`
2. `apps/web/src/app/feedback-form-validation.ts:1,8` (does **not** send context; no change)
3. `packages/contracts/test/feedback-contracts.test.ts`
4. `apps/web/test/feedback-form-validation.test.ts:3,28`

`feedbackContextSchema` has no other direct importers. Barrel `packages/contracts/src/index.ts:21` already `export *`.

## Related Code Files

- Create: none
- Modify:
  - `packages/contracts/src/feedback-contracts.ts` — extend schema
  - `packages/contracts/test/feedback-contracts.test.ts` — accept/strip/reject/legacy
  - `apps/api/src/feedback/feedback.service.ts` — `FeedbackDocument.context` + `normalizeContext`
  - `apps/api/src/feedback/feedback.service.test.ts` — persist new keys; drop banned keys; legacy list
- Delete: none

Do **not** modify `feedback.controller.ts`, `admin.controller.ts`, or add a Mongo index.

## Implementation Steps

1. In `packages/contracts/src/feedback-contracts.ts`, add `feedbackScreenSchema` and extend `feedbackContextSchema`:

```ts
export const feedbackScreenSchema = z.enum([
  'questions',
  'custom',
  'full_test_picker',
  'submit',
  'results',
  'submissions',
  'full_test_results',
  'other',
])
export type FeedbackScreen = z.infer<typeof feedbackScreenSchema>

const feedbackIdSchema = z.string().trim().min(1).max(64).nullish()

export const feedbackContextSchema = z.object({
  path: z.string().trim().min(1).max(500).optional(),
  locale: z.string().trim().min(1).max(32).optional(),
  appVersion: z.string().trim().min(1).max(64).optional(),
  screen: feedbackScreenSchema.optional(),
  questionId: feedbackIdSchema.optional(),
  submissionId: feedbackIdSchema.optional(),
  fullTestSessionId: feedbackIdSchema.optional(),
  task1QuestionId: feedbackIdSchema.optional(),
  task2QuestionId: feedbackIdSchema.optional(),
})
```

Keep `createFeedbackRequestSchema` / `adminFeedbackItemSchema` as-is (they already nest this object).

2. In `FeedbackDocument` (`feedback.service.ts:15-19`), widen `context` to the same optional keys. Import `FeedbackContext` from `@writebuddy/contracts` **or** duplicate the optional shape inline — match existing inline style if that is less churn. Either way, keys must match the schema.

3. Replace `normalizeContext` (`feedback.service.ts:86-99`) with an explicit second allowlist. Copy only if present (truthy string). Path strip unchanged. Do **not** spread `context`. Do **not** silently truncate IDs. `if (context.questionId)` already skips `null`. Oversize (65+) still **Zod-rejects** for raw API clients — that is correct. FAB never sends oversize (phase 2 `opaqueId` omits).

```ts
function normalizeContext(
  context: CreateFeedbackRequest['context'],
): FeedbackDocument['context'] {
  if (!context) return {}
  const out: FeedbackDocument['context'] = {}
  if (context.path) {
    const pathOnly = context.path.split(/[?#]/)[0]?.trim() ?? ''
    if (pathOnly) out.path = pathOnly.slice(0, 500)
  }
  if (context.locale) out.locale = context.locale
  if (context.appVersion) out.appVersion = context.appVersion
  if (context.screen) out.screen = context.screen
  if (context.questionId) out.questionId = context.questionId
  if (context.submissionId) out.submissionId = context.submissionId
  if (context.fullTestSessionId) out.fullTestSessionId = context.fullTestSessionId
  if (context.task1QuestionId) out.task1QuestionId = context.task1QuestionId
  if (context.task2QuestionId) out.task2QuestionId = context.task2QuestionId
  return out
}
```

4. Extend contract tests. Do **not** weaken existing strip/query tests.

   - Accept optional new fields (`screen: 'results'`, `questionId: 'custom'`, `questionId: 'fallback-task1-housing'`, 24-hex, `submissionId`, `fullTestSessionId`, task ids).
   - Accept `questionId: null` (and other ID nulls) — parse succeeds; field omitted from stored doc.
   - Strip unknown nested context keys: `questionTitle`, `essay`, `query`, `search`, `prompt`, `grading`, `tab`, `revise`.
   - Reject unknown `screen` (`leaderboard`, `full_test`, `checkout`).
   - Reject ID length 65 on the **API schema** (malformed clients). Do not weaken this to truncate.
   - Admin list item with **only** `{ path }` still parses.
   - Admin list item with new fields parses.

5. Extend service tests:

   - Persist new allowlisted keys (exact `deepEqual` on `doc.context`).
   - Pass banned keys via `as never` on `context`; assert they are absent on insert (defense in depth).
   - Keep existing `?token=secret#panel` → `/results` assertion (`feedback.service.test.ts:49-71`).
   - `listForAdmin` maps new keys when present; legacy `{ path }` row still returns without throwing.

6. Run:

```bash
pnpm --filter @writebuddy/contracts test
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api exec node --import tsx --test src/feedback/feedback.service.test.ts
```

## Success Criteria

- [ ] `feedbackContextSchema` has locked optional fields only; no title/tab/revise.
- [ ] Unknown nested context keys stripped; unknown `screen` rejected; ID >64 rejected on API; `null` IDs parse and are omitted.
- [ ] `custom` + `fallback-task1-housing` accepted (no ObjectId regex).
- [ ] `normalizeContext` does not spread input; path query/hash still stripped.
- [ ] Legacy 3-field create + list tests still green.
- [ ] Controller/admin routes unchanged.

## Risk Assessment

| Risk | L×I | Mitigation | Signal it broke | Pre-decided response |
|------|-----|------------|-----------------|----------------------|
| New fields required by accident → old admin rows / old clients fail | Med×High | All optional; test legacy `{ path }` parse + list | Contract test "legacy admin item" fails or GET 500 | Revert required; keep optional |
| `normalizeContext` spreads and persists title/query | Med×High | Explicit copy; service test with `as never` banned keys | Insert `deepEqual` contains `questionTitle`/`query` | Remove spread; copy allowlist only |
| ObjectId regex added "to be safe" | Low×Med | Locked: max 64 only | `fallback-task1-housing` / `custom` rejected | Delete regex |
| Deploy schema without FAB (phase 2) | Low×Low | Ship phase 1+2 together | Extra client keys stripped on old API; no crash | Hold deploy until phase 2 lands |
| `null` ID 400s the user message | High×High | `.nullish()` on ID schema; `if (field)` skip in normalize | Contract test `questionId: null` fails or live 400 toast | Keep `.nullish()`; never `.optional()` alone |
| Stale-store signal (server) | n/a | Server cannot invent IDs; it only copies client allowlist. Client-attested IDs are not a privilege boundary (same as `message`). | n/a | Ownership is phase 2 |

Rollback: revert the four files. Extra Mongo keys on already-inserted docs are inert. No migration to undo.
