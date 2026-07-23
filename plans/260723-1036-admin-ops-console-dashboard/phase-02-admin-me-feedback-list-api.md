---
phase: 2
title: "Admin me + Feedback list API"
status: completed
priority: P1
effort: "4-6h"
dependencies: [1]
---

# Phase 2: Admin me + Feedback list API

## Overview

Add `GET /admin/me` for client nav gate and paginated `GET /admin/feedback` with shared Zod contracts. Harden feedback admin reads behind the same AdminGuard stack.

## Requirements

- Functional:
  - `GET /admin/me` → `{ ok: true }` for admins; 403 otherwise
  - Shared contracts for admin feedback list query + response
  - `GET /admin/feedback?page&limit` returns items sorted by `createdAt` desc
  - Response fields: id, userId, type, message, allowContact, context, createdAt (ISO)
- Non-functional:
  - Default page=1, limit=20, max limit=50 (mirror submissions)
  - Index `createdAt` if cheap to ensure (createIndex on first list or module onModuleInit — prefer ensureIndex in service first call or module init following existing patterns)
  - No HTML sanitization needed server-side for storage; client renders plain text

## Architecture

Prefer a small dedicated admin surface to avoid scattering:

Option A (recommended, KISS): extend `AiUsageStatsController` or introduce `AdminController` under `apps/api/src/admin/` that owns `me` + mounts feedback list service.

Recommended structure:

```text
apps/api/src/admin/
  admin.module.ts          # imports AuthModule, FeedbackModule pieces or provides list service
  admin.controller.ts      # GET me, GET feedback (and optionally re-export usage later)
```

Keep existing `AiUsageStatsController` path `/admin/usage-stats` with AdminGuard (phase 1) to avoid breaking clients — do **not** require moving it in v1.

Feedback list lives in `FeedbackService.listForAdmin(page, limit)` + admin controller endpoint.

Contracts in `packages/contracts/src/feedback-contracts.ts` (extend) + export from `packages/contracts/src/index.ts`.

### Contract sketch

```ts
// query
adminFeedbackListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

// item
adminFeedbackItemSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  type: feedbackTypeSchema,
  message: z.string(),
  allowContact: z.boolean(),
  context: feedbackContextSchema,
  createdAt: z.string().datetime({ offset: true }), // or z.string().min(1) if Date.toISOString()
})

// response
adminFeedbackListResponseSchema = z.object({
  items: z.array(adminFeedbackItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  totalPages: z.number().int().min(0),
})

// me
adminMeResponseSchema = z.object({ ok: z.literal(true) })
```

## Related Code Files

- Create: `apps/api/src/admin/admin.controller.ts` (or equivalent)
- Create: `apps/api/src/admin/admin.module.ts` (if split)
- Modify: `apps/api/src/feedback/feedback.service.ts` — `listForAdmin`
- Modify: `apps/api/src/feedback/feedback.service.test.ts`
- Create: contracts tests if package has test harness; else pure schema tests next to contracts
- Modify: `packages/contracts/src/feedback-contracts.ts`
- Modify: `packages/contracts/src/index.ts` if needed for exports
- Modify: `apps/api/src/app.module.ts` if new module
- Modify: `apps/api/src/feedback/feedback.module.ts` — export service if admin module imports it

## TDD steps

1. Contract tests for query defaults/coercion and response shape
2. `FeedbackService.listForAdmin` tests with mocked collection:
   - empty collection → empty items, total 0
   - pagination skip/limit
   - maps `_id` to string id
   - sorts createdAt desc
   - ISO serializes createdAt
3. Controller guard composition: AuthGuard + AdminGuard on admin routes
4. Implement to green

## Implementation Steps

1. Extend contracts + export
2. Implement service list method
3. Add admin controller with **class-level** `@UseGuards(AuthGuard, AdminGuard)` for `me` + `feedback` endpoints; Zod query parse (BadRequest on invalid)
4. Wire module
5. Optional: `createIndex({ createdAt: -1 })` ensure

## Success Criteria

- [ ] Admin can `GET /admin/me` → 200 `{ ok: true }`
- [ ] Non-admin → 403 on me and feedback list
- [ ] Feedback list paginated + sorted desc
- [ ] Contract + service tests green
- [ ] Existing `POST /feedback` unchanged

## Risk Assessment

- **Risk:** Multiple `@Controller('admin')` classes fine in Nest — confirm no path collision.
- **Risk:** Date serialization timezone — use `toISOString()`.
- **Risk:** Large messages — already capped at create (1000); still plain-text on read.
