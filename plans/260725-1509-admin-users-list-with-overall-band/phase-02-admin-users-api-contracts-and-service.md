---
phase: 2
title: "Search/sort modes + API tests"
status: pending
priority: P1
effort: "5h"
dependencies: [1]
---

# Phase 2: Search/sort modes + API tests

## Overview

Hoàn thiện EXPANSION query: `q` (Clerk search) và `sort` hybrid (Clerk-first vs Mongo-first). Thêm service tests với fake Db + mocked Clerk client.

## Requirements

- Functional: `sort=createdAt|lastGradedAt|overallBand` (default createdAt); `q` filters; Mongo-first path for band/date sorts; honest `total` semantics per mode
- Non-functional: batch Clerk ≤100; no per-row getUser; service tests cover multi-grade “latest wins”

## Architecture

```text
sort=createdAt (+ optional q)
  → Clerk getUserList({ query, orderBy: created_at, limit, offset })
  → enrich Mongo

sort=lastGradedAt|overallBand (+ optional q)
  → if q: Clerk getUserList({ query, limit: 100+? }) collect ids (cap documented)
  → aggregate all (or $in ids) latest band/date
  → $sort by field desc → skip/limit
  → Clerk getUserList({ userId: pageIds }) hydrate
  → subscriptions enrich
```

**q + Mongo-sort cap:** If Clerk query returns >N ids (suggest N=500 for v1), truncate with logger warn OR return 400 `query too broad` — pick **400 with message** for honesty (KISS). Document in contracts description.

## Related Code Files

- Modify: `packages/contracts/src/admin-users-contracts.ts` (finalize q/sort enums)
- Modify: `apps/api/src/admin/admin-users.service.ts`
- Create: `apps/api/src/admin/admin-users.service.test.ts`
- Modify: `packages/contracts/test/admin-users-contracts.test.ts` (sort/q validation)

## Implementation Steps

1. Lock query schema:
   - `q`: optional `z.string().trim().max(200)`
   - `sort`: `z.enum(['createdAt','lastGradedAt','overallBand']).default('createdAt')`

2. Implement Mongo-first branch:
   - Pipeline: `$sort gradedAt:-1` → `$group` → `$sort` by `lastGradedAt` or `overallBand` desc → `$facet` or count+skip/limit
   - Use index `{ userId: 1, gradedAt: -1 }` for per-user latest; for global sort-by-band after group, accept collection scan of grouped users (ops scale OK for v1)

3. Implement `q` on Clerk-first: pass `query: q` to `getUserList`.

4. Implement `q` on Mongo-sort: resolve id set via Clerk; empty set → empty page; oversized set → BadRequest.

5. Tests (fake Mongo + stub Clerk):
   - Two grading docs same user → item shows newer overallBand + lastGradedAt
   - No grading → nulls
   - Subscription active premium vs missing → free
   - sort=overallBand orders correctly across users
   - page/limit clamp
   - q empty-match → empty items total 0

6. Do not add new indexes unless profiling shows need; existing grading + subscriptions indexes sufficient for v1.

## Success Criteria

- [x] `sort=overallBand` returns users ordered by latest band desc
- [x] `sort=lastGradedAt` ordered by latest grade time desc
- [x] `q` narrows Clerk-first list
- [x] Multi-grade fixture asserts latest band only
- [x] Service + contracts tests green

## Risk Assessment

- Clerk `query` semantics differ by Clerk version — verify against installed `@clerk/backend` docs during cook
- Global `$group` all grading users can be heavy — accept for admin ops v1; stretch: denorm `lastGradedAt` onto `user_progress_stats`
- Mixing totals (Clerk vs graded count) confuses UI — `universe` already required in Phase 1 contracts; Phase 2 must set `graded` on Mongo-sort paths
