---
title: "Admin users list with overall band"
description: "EXPANSION: /admin/users menu + searchable/sortable table showing identity, email, plan, last graded, latest overallBand from grading_results."
status: pending
priority: P1
effort: "2-3d"
issue: 84
branch: "develop"
tags: [feature, admin, frontend, api, clerk, mongodb, expansion]
blockedBy: []
blocks: []
created: 2026-07-25
mode: hard
scope: expansion
---

# Admin users list with overall band

## Overview

Thêm menu **Users** trong Admin Console (`/admin`) → trang `/admin/users` dạng table. EXPANSION: search, sort, cột identity / email / plan / last graded / **overall hiện tại** = latest graded `overallBand` từ `grading_results` (không dùng `user_settings.currentBand`). User detail route = stretch (defer).

Scope challenge: **A EXPANSION** + overall source **(1) latest graded**.

Research/scout:
- `plans/reports/scout-2026-07-25-admin-users-list.md`
- Researcher agents hit API limit — design locked from scout + existing Feedback/Leaderboard patterns.

## Scope Challenge

- Mode: **EXPANSION** (user chose A)
- Existing: AdminShell sidebar, AdminGuard, Feedback inbox table, Clerk batch `getUserList`, `subscriptions`, `grading_results` index `{userId, gradedAt:-1}`
- Minimum would skip search/sort/extra columns — EXPANSION keeps them
- Complexity: 3 phases; justified by API hybrid modes + web + tests/docs

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Menu Users trong admin sidebar → `/admin/users` | P1 |
| 2 | `GET /admin/users` paginated, AdminGuard, contracts | P1 |
| 3 | Table: displayName, email, plan, overallBand, lastGradedAt | P1 |
| 4 | Search by email/name (`q`) | P1 |
| 5 | Sort: `createdAt` \| `lastGradedAt` \| `overallBand` | P1 |
| 6 | User detail route | Stretch (defer) |

## Decisions (locked for cook)

| Decision | Choice | Why |
|----------|--------|-----|
| Overall column | Latest `grading_results.overallBand` via `$sort gradedAt:-1` + `$group $first` | User lock; matches tracking “current graded” |
| Not overall | `user_settings.currentBand` | Self-reported, out of scope |
| Default list universe | **Clerk-first** `users.getUserList` (order `created_at` desc) | Full account directory for ops; free/never-graded still visible |
| Sort by lastGraded / overallBand | **Mongo-first** path on `grading_results` (distinct users with grades), then Clerk batch hydrate | Index-friendly; avoids post-sort of full Clerk set |
| Search `q` | Clerk `query` (email/name) on Clerk-first path; when Mongo-sort active + `q` set → resolve matching Clerk ids then intersect/filter | Native search without loading all users |
| Plan column | Mongo `subscriptions` by `userId`; missing → `tier: "free"`, `status: null` | Sparse `users` docs miss free accounts |
| Email | Prefer primary emailAddress; fallback first; show even if unverified (admin ops) | Ops need contact; PDF path stays verified-only |
| Identity batch | Reuse leaderboard pattern: `getUserList({ userId: batch })` ≤100, Anonymous fallback | Avoid N+1 |
| Pagination | Same as feedback: page≥1, limit 1..50 default 20, `totalPages` | Existing contract pattern |
| Auth | Existing `AuthGuard` + `AdminGuard` only | No new auth model |
| UI pattern | Clone `admin-feedback-inbox` (Card + shadcn Table + Prev/Next); add Input + Select for q/sort | No new DataTable |
| User detail | **Out of cook scope** | Stretch; list is enough for EXPANSION ask |

### List-mode contract (implementers)

```text
GET /admin/users?page&limit&q&sort
sort ∈ createdAt | lastGradedAt | overallBand  (default createdAt)
order fixed desc for v1 (YAGNI asc)

if sort === createdAt (default):
  Clerk getUserList({ limit, offset, query: q?, orderBy: 'created_at' })
  enrich page ids → subscriptions + grading latest aggregate
else:
  Mongo aggregate latest band/date per userId, sort/skip/limit
  if q: Clerk query → Set(ids) → $match userId $in before sort page
  Clerk batch hydrate names/emails for page
```

Document in API response or OpenAPI comment which universe `total` counts (Clerk total vs graded-user total) so UI copy stays honest.

## Non-goals

- User detail / edit / impersonate
- CSV export
- Clerk role metadata admin
- Changing AdminGuard / allowlist model
- Showing `user_settings.currentBand` as Overall
- Student-facing user directory

## Architecture

```text
AdminGate → AdminShell sidebar [Users]
  → /admin/users → AdminUsersList
       ↓ authFetch
GET /admin/users  (AuthGuard + AdminGuard)
  AdminUsersService
    ├─ Clerk getUserList / query
    ├─ subscriptions.find({ userId: $in })
    └─ grading_results.aggregate($match $in → $sort → $group $first)
```

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contracts + Admin users API](./phase-01-start.md) | pending |
| 2 | [Search/sort modes + API tests](./phase-02-admin-users-api-contracts-and-service.md) | pending |
| 3 | [Web table + nav](./phase-03-admin-users-web-table-and-nav.md) | pending |

## Dependencies

- Depends on completed Admin Ops Console (#66) patterns — **not blocked** by unfinished PDF plan `260725-1354-…`
- Admin sidebar plan `260724-1411-…` already delivered sidebar in tree; this plan only adds one NAV item — **no blockedBy**

## Success Criteria

- [ ] Sidebar có mục Users; active state đúng trên `/admin/users`
- [ ] Table hiện displayName, email, plan (tier/status), overallBand (hoặc "—"), lastGradedAt (hoặc "—")
- [ ] overallBand = latest graded, verified by service test with multi-grade fixture
- [ ] Search `q` lọc theo email/name (Clerk)
- [ ] Sort `lastGradedAt` / `overallBand` dùng Mongo-first path
- [ ] Non-admin → 403; unauthenticated → 401
- [ ] `pnpm --filter @writebuddy/contracts test` + focused API/web tests pass

## Red Team Review (controller self-pass — reviewer agents API-limited)

| Finding | Severity | Disposition | Evidence |
|---------|----------|-------------|----------|
| Clerk `getUserList` `query`/`orderBy` unused in repo today — API may differ by SDK | High | Accept | Leaderboard only batches by `userId` (`apps/api/src/leaderboard/leaderboard.service.ts:240`); cook must verify against installed `@clerk/backend` |
| Mongo-first `$group` all graders can be heavy | Medium | Accept (note) | Index helps per-user latest (`ensure-indexes.service.ts:22-32`); global sort after group is ops-scale v1 risk — stretch denorm later |
| `universe` field needed so UI totals not lying | High | Accept | Apply in Phase 1 contracts, not wait Phase 2 |
| Never-graded users disappear on band/date sort | Medium | Accept (document) | Intentional Mongo-first universe; UI label via `universe` |
| Email PII in admin JSON | Medium | Reject as blocker | AdminGuard fail-closed (`admin.guard.ts`); ops surface by design; no public route |
| User detail stretch creep | Low | Reject | Already non-goal |

### Whole-Plan Consistency Sweep

- Unresolved contradictions: 0 after applying `universe` to Phase 1
- Stale terms: none
- Rejected: Clerk roles, `user_settings.currentBand`, DataTable invent

## Validation Log

### Verification Results (vibe 2026-07-25)
- Claims checked: 10
- Verified: 10 | Failed: 0 | Unverified: 0
- Tier: Standard (3 phases)
- Failures: none
- Evidence: AdminGuard `admin.controller.ts:18`; feedback pagination `feedback.service.ts` + `feedback-contracts.ts`; leaderboard Clerk batch `leaderboard.service.ts:235-240`; grading index `ensure-indexes.service.ts:22-24`; admin-nav union; contracts clone pattern; `user_settings.currentBand` exists but excluded

### Interview
- Skipped re-ask: decisions locked in issue #84 + plan Open Questions none; user invoked `/ak:vibe --ship --beta` on existing plan.
- Reconfirmed: EXPANSION + overall = latest graded; Clerk-first default; Mongo-first for band/date sorts; `universe` required.

### Red Team Gate (vibe re-run)
- Fresh adversarial spawn hit API usage limit; reused controller self-pass Red Team Review above.
- No new Critical findings with codebase evidence beyond already Accepted rows.
- Consistency: universe in Phase 1; non-goals unchanged; 0 unresolved contradictions.

## Open Questions

None — universe/sort/search/email locked above. Stretch detail deferred.

## Advice note

`--advice` requested; `kongming` + researcher spawns hit API usage limit. Design + red-team above is controller adjudication from scout evidence (`plans/reports/scout-2026-07-25-admin-users-list.md`). Re-run kongming before cook if API budget returns.

<!-- slug: admin-users-list-with-overall-band -->
