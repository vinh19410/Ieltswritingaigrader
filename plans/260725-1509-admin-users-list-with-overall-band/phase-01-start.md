---
phase: 1
title: "Contracts + Admin users API"
status: pending
priority: P1
effort: "6h"
dependencies: []
---

# Phase 1: Contracts + Admin users API

## Overview

Thêm shared contracts cho admin users list và `GET /admin/users` với Clerk-first default page + Mongo enrich (subscriptions + latest grading overallBand/lastGradedAt). Search/sort hybrid modes hoàn thiện ở Phase 2; Phase 1 ship default path end-to-end.

## Requirements

- Functional: `adminUsersListQuerySchema` (page, limit; optional q/sort stubs allowed), item + response schemas; `AdminUsersService.list` Clerk-first; enrich plan + overall; wire `AdminController` + module
- Non-functional: AdminGuard on endpoint; no N+1 Clerk `getUser`; limit≤50; never use `user_settings.currentBand`

## Architecture

```text
packages/contracts admin-users-contracts
  → AdminController GET users
  → AdminUsersService
       Clerk getUserList(offset/limit)
       subscriptions $in
       grading_results aggregate latest per userId
```

## Related Code Files

- Create: `packages/contracts/src/admin-users-contracts.ts`
- Create: `packages/contracts/test/admin-users-contracts.test.ts`
- Create: `apps/api/src/admin/admin-users.service.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `apps/api/src/admin/admin.controller.ts`
- Modify: `apps/api/src/admin/admin.module.ts`

## Implementation Steps

1. Add Zod contracts mirroring feedback pagination shape:

```ts
// query: page, limit (1..50 default 20), q optional string, sort optional enum
// item: userId, displayName, email (nullable), imageUrl (nullable),
//       plan: { tier: string, status: string | null, endDate: string | null },
//       overallBand: number | null, lastGradedAt: string | null, createdAt: string
// response: items, total, page, limit, totalPages,
//           universe: 'clerk' | 'graded'   // required — UI total label honesty
```

Cook gate: verify `getUserList` supports `orderBy` / `offset` / `query` on the installed `@clerk/backend` before coding; if `orderBy` missing, fall back to default Clerk order and document.

2. Export from `packages/contracts/src/index.ts`.

3. Implement `AdminUsersService`:
   - Inject `MONGO_DB` + `createClerkClient` (same env pattern as leaderboard/notification)
   - Default list: `users.getUserList({ limit, offset: (page-1)*limit, orderBy: 'created_at' })`
   - Map Clerk user → displayName (first+last | username | email local-part | Anonymous)
   - Email: `primaryEmailAddress?.emailAddress` ?? first `emailAddresses[0]`
   - Batch enrich:
     - `subscriptions.find({ userId: { $in: ids } })` → map; missing → `{ tier: 'free', status: null, endDate: null }`
     - Aggregate grading_results:

```js
[
  { $match: { userId: { $in: ids } } },
  { $sort: { userId: 1, gradedAt: -1 } },
  { $group: {
      _id: '$userId',
      overallBand: { $first: '$overallBand' },
      lastGradedAt: { $first: '$gradedAt' },
  }},
]
```

   - `total` / `totalPages` from Clerk `totalCount` (document in code comment)
   - Clamp page/limit like `FeedbackService.listForAdmin`

4. Controller: validate query with Zod; `BadRequestException` on fail; return response.

5. Module: provide `AdminUsersService` (Db already global).

6. Contract unit tests: coerce page/limit, reject limit>50, parse item with null overallBand.

## Success Criteria

- [x] `GET /admin/users` returns paginated items with plan + overallBand/lastGradedAt for graded users
- [x] Users never graded show `overallBand: null`, `lastGradedAt: null`
- [x] Missing subscription → free plan shape
- [x] Contracts tests pass
- [x] Non-admin still 403 via existing guards

## Risk Assessment

- Clerk rate limits on large offsets — keep limit≤50; Phase 2 search uses query not full scan
- Deleted Clerk users — not in list (Clerk-first); Mongo orphans ignored until Mongo-sort path
- PII email in response — admin-only; do not log full payloads
