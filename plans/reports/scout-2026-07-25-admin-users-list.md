# Scout: Admin Users list (`/admin/users`) EXPANSION

Date: 2026-07-25  
Scope locked: search, sort, extra columns (email, plan/subscription, last graded), latest graded `overallBand` (NOT `user_settings.currentBand`), detail later.  
Work context: WriteBuddy monorepo.

Status: **DONE_WITH_CONCERNS**

---

## 1. Admin web patterns

| Piece | Path | Notes |
|-------|------|-------|
| Nav type + active helper | `apps/web/src/app/admin-nav.ts:1-16` | `AdminNavItem.to` currently only `"/admin" \| "/admin/feedback"` — must extend for `/admin/users` |
| Left sidebar | `apps/web/src/app/components/admin-sidebar-menu.tsx:22-27` | Hardcoded `NAV` array (Usage + Feedback). Add Users item here |
| Shell | `apps/web/src/app/admin-shell.tsx:9-30` | `SidebarProvider` + `AdminSidebarMenu` + `<Outlet />` |
| Gate | `apps/web/src/app/components/admin-gate.tsx:7-47` | Clerk signed-in + `fetchAdminMe`; 401/403 → `/questions` |
| Layout route | `apps/web/src/routes/admin.tsx:6-17` | `AuthTokenProvider` → `AdminGate` → `AdminShell` |
| Usage page | `apps/web/src/routes/admin/index.tsx` | `/admin/` |
| Feedback page | `apps/web/src/routes/admin/feedback.tsx` | Thin route → component |
| Feedback table UI | `apps/web/src/app/components/admin-feedback-inbox.tsx:21-136` | **Canonical list pattern**: TanStack Query `["admin","feedback",…]`, page state, Card + shadcn `Table`, Prev/Next |
| Usage table UI | `apps/web/src/app/components/admin-usage-dashboard.tsx` | Same Table + Input filters |
| API client | `apps/web/src/app/api-client.ts:640-692` | `fetchAdminMe`, `fetchAdminUsageStats`, `fetchAdminFeedback` via `authFetch` + `ApiHttpError` |
| Route tree | `apps/web/src/routeTree.gen.ts` | Auto-gen after new `routes/admin/users.tsx` |

Docs confirm no student-nav admin link; shell is separate (`docs/system-architecture.md` ~184-189).

---

## 2. Admin API patterns

| Piece | Path | Notes |
|-------|------|-------|
| Controller | `apps/api/src/admin/admin.controller.ts:17-40` | `@Controller('admin')` + `@UseGuards(AuthGuard, AdminGuard)`; `GET me`, `GET feedback` |
| Module | `apps/api/src/admin/admin.module.ts:1-10` | Imports `AuthModule`, `FeedbackModule` only — new users service needs wiring here |
| Guard | `apps/api/src/auth/admin.guard.ts:12-30` | Fail-closed `ADMIN_USER_IDS` CSV → Set; missing/non-member → 403 |
| Parser | `apps/api/src/auth/admin-user-ids.ts` | Pure CSV parse |
| Auth | `apps/api/src/auth/auth.guard.ts:19-38` | Clerk `verifyToken` → `request.userId = payload.sub` |
| Feedback list svc | `apps/api/src/feedback/feedback.service.ts:47-83` | Pagination contract: clamp page≥1, limit≤50; `countDocuments` + `find.sort.skip.limit`; map `_id`→`id`, Date→ISO; `totalPages` |
| Usage (sibling controller) | `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts:7-31` | Same `/admin` path prefix, separate controller under AiUsageLog module |

**Pagination contract shape** (reuse for users list):

```ts
// packages/contracts/src/feedback-contracts.ts:33-56
{ page, limit }  // coerce, page≥1, limit 1..50 default 20
→ { items, total, page, limit, totalPages }
```

Also generic helper: `packages/contracts/src/submission-history-contracts.ts:4-20` (`paginatedResponseSchema` / `PaginatedResponse<T>`).

---

## 3. Where users / identities live

### Clerk (authoritative identity + email + display name)

- Web: `@clerk/clerk-react` (`AdminGate`, account menu avatar/email).
- API: `@clerk/backend` `verifyToken` (AuthGuard); `createClerkClient().users.getUser` / `getUserList`.
- Email resolution examples:
  - `apps/api/src/notification/notification.service.ts:47-54` (any first email)
  - `…:102-111` (verified primary only — grading PDF)
  - Batched identity: `apps/api/src/leaderboard/leaderboard.service.ts:218-285` — **batch 100** `getUserList({ userId })`, Redis cache, fallback `leaderboard_user_identities`
  - Seed script same batch pattern: `apps/api/src/scripts/seed-leaderboard-dummy-users.ts:212-218`

### Mongo `users` (sparse tier mirror — NOT full user directory)

Fields observed: `clerkId`, `tier`, optional `renewalReminderAt`.

Written on:

- Subscription activate upsert: `subscription.service.ts:53-57`
- Downgrade/reconcile: `…:110-113`, `…:127-132`
- Renewal reminder flag: `notification.service.ts:78-81`

**Gap:** free users who never paid / never got renewal upsert **may have no `users` doc**. Quota guard defaults missing → `'free'` (`tier-aware-quota.guard.ts:36-37`). **No `users` index in `ensure-indexes.service.ts`.**

### Mongo `subscriptions` (plan source of truth)

- Unique `{ userId: 1 }`, `{ status: 1, endDate: 1 }` — `ensure-indexes.service.ts:64-71`
- Shape via `getSubscription`: tier, period, start/end ISO, autoRenew, status (`subscription.service.ts:62-72`)
- Contracts: `packages/contracts/src/subscription-contracts.ts`, tiers `pricing-tiers.ts` (`free` \| `premium` \| `pro`)

### Premium badge (web only, not admin)

- `account-menu.tsx:65-68` — "Premium" pill when `useHasActiveSubscription()` (`subscription.status === "active"`)
- Sidebar Crown CTA when no active sub — `app-sidebar-menu.tsx:124-132`

### Other identity stores

- `leaderboard_user_identities` — displayName/avatar for dummy/missing Clerk (leaderboard only)
- `user_settings` — `currentBand` (self-reported) — **out of scope for "Overall hiện tại"**
- `email_leads` — marketing capture emails, unrelated to Clerk accounts

---

## 4. `overallBand` + "latest graded" per user

### Source of truth for graded overall

Persisted on grade:

```223:240:apps/api/src/grading/grading.service.ts
await this.db.collection('grading_results').insertOne({
  userId,
  essayId,
  …
  overallBand: gradingResult.overallBand,
  …
  gradedAt: new Date(),
});
```

### What "Overall hiện tại" already means in product

Tracking recompute sorts `gradedAt: 1`, takes **last** doc's `overallBand` → writes `user_progress_stats.overallBand` (`tracking-stats.service.ts:52-94`, `148-153`).

Sidebar prefers tracking over settings: `app-sidebar-menu.tsx:138-142`  
`(trackingData?.overallBand ?? settings?.currentBand)`.

**User lock:** admin column = latest graded from submissions = `grading_results` (or denorm `user_progress_stats.overallBand`), **never** `user_settings.currentBand`.

### Indexes (efficient per-user latest)

`ensure-indexes.service.ts:22-32`:

- `{ userId: 1, gradedAt: -1 }` on `grading_results` ← best for page-batch `$match userId $in` + sort/group
- `{ gradedAt: -1, userId: 1 }` ← time-range / global recency
- `{ essayId: 1 }` unique
- `user_progress_stats` unique `{ userId: 1 }`

### Aggregation patterns already in repo

Leaderboard "last band" style (`leaderboard.service.ts:186-187`):

```js
{ $sort: { gradedAt: 1 } },
{ $group: { _id: '$userId', firstBand: { $first: '$overallBand' }, lastBand: { $last: '$overallBand' }, … } }
```

**Recommended admin enrich (page-sized, index-friendly):**

```js
db.grading_results.aggregate([
  { $match: { userId: { $in: pageUserIds } } },
  { $sort: { userId: 1, gradedAt: -1 } },
  { $group: {
      _id: '$userId',
      overallBand: { $first: '$overallBand' },
      lastGradedAt: { $first: '$gradedAt' },
  }},
])
```

Alt denorm: `user_progress_stats.overallBand` for band only — **lacks `lastGradedAt`** (only `lastUpdatedAt` = recompute time). Prefer live group from `grading_results` for both columns, or extend denorm later.

---

## 5. Existing admin contracts

File: `packages/contracts/src/feedback-contracts.ts` (re-export `packages/contracts/src/index.ts:20`)

| Schema | Lines | Shape |
|--------|-------|-------|
| `adminFeedbackListQuerySchema` | 33-36 | page/limit coerce |
| `adminFeedbackItemSchema` | 39-47 | id, userId, type, message, allowContact, context, createdAt |
| `adminFeedbackListResponseSchema` | 50-56 | items/total/page/limit/totalPages |
| `adminMeResponseSchema` | 59-61 | `{ ok: true }` |

Usage stats separate: `packages/contracts/src/usage-stats-contracts.ts`.

**No `adminUsers*` contracts exist.**

---

## 6. Reusable table / UI

- **No `DataTable` component** in repo (grep empty).
- shadcn primitives: `apps/web/src/app/components/ui/table.tsx`
- Also available: `ui/pagination.tsx`, `ui/input.tsx`, `ui/badge.tsx`, `ui/card.tsx`, `ui/button.tsx`, `ui/select.tsx`
- Admin lists **do not** use `ui/pagination` yet — manual Prev/Next buttons in feedback inbox.
- **Reuse pattern:** clone `admin-feedback-inbox.tsx` structure, not invent DataTable.

---

## 7. Existing admin users endpoints / stubs

**None.** Grep `/admin/users`, `AdminUsers`, `listUsers` admin → empty.  
Admin surface today: `me`, `feedback`, `usage-stats` only.

---

## 8. Test patterns

| Layer | Path | What covered |
|-------|------|--------------|
| Guard unit | `apps/api/src/auth/admin.guard.test.ts` | allow / deny / empty allowlist / missing userId |
| Parser unit | `apps/api/src/auth/admin-user-ids.test.ts` | CSV edge cases |
| List service | `apps/api/src/feedback/feedback.service.test.ts:97-204` | fake Db: sort/skip/limit, clamp page/limit, empty totalPages |
| Contracts | `packages/contracts/test/feedback-contracts.test.ts` | query coerce/bounds, response parse, adminMe |
| Web nav | `apps/web/test/admin-nav-active.test.ts` | exact vs prefix active rules |
| Controller e2e | **missing** for AdminController (reviewer noted) |

**No** `ai-usage-stats` unit test file found.

Recommended for users: mirror feedback — contracts test + service fake-Db aggregation/join tests + extend `admin-nav-active` for `/admin/users`; optional guard already covered.

---

## Recommended data sources (EXPANSION columns)

| Column | Recommended source | Why |
|--------|-------------------|-----|
| User identity (id, name, avatar) | **Clerk** `getUser` / `getUserList` (batch ≤100 like leaderboard) | Only complete identity store |
| Email | **Clerk** primary (or first) emailAddress | Not stored in Mongo `users` |
| Plan / subscription | Mongo **`subscriptions`** by `userId` (= clerkId); fallback tier from `users.tier` or `'free'` | Status/period/endDate live here |
| Last graded date | Mongo **`grading_results.lastGradedAt`** via `$group` `$first` after `gradedAt: -1` | Direct event timestamp |
| Latest overallBand | Same aggregation `$first overallBand` **or** `user_progress_stats.overallBand` | Matches tracking "current"; **not** `user_settings.currentBand` |

### Listing universe (design fork — concern)

| Approach | Pros | Cons |
|----------|------|------|
| A. Clerk `users.getUserList` (+ query for email search) | Full accounts, native search | Rate limits; enrich N Mongo lookups; sort by plan/band hard (must post-filter or dual-query) |
| B. Distinct `grading_results.userId` / stats | Fast Mongo sort by lastGraded/band | Misses never-graded users |
| C. Mongo `users` + `subscriptions` | Easy plan filter | Misses free never-upserted users |

**EXPANSION with email search** → lean **A** for search-by-email/name, Mongo enrich for plan + graded stats.  
**Sort by lastGraded / overallBand** → may need **B-primary** query path (Mongo aggregate first) then Clerk batch hydrate — hybrid API flags (`sort=lastGradedAt` vs `q=email`).

---

## Exact files to create / modify

### Create

- `packages/contracts/src/admin-users-contracts.ts` (or extend `feedback-contracts` — prefer **new file** for clarity)
- `packages/contracts/test/admin-users-contracts.test.ts`
- `apps/api/src/admin/admin-users.service.ts` (+ `.test.ts`)
- `apps/web/src/routes/admin/users.tsx`
- `apps/web/src/app/components/admin-users-list.tsx`
- Optional later: `apps/web/src/routes/admin/users.$userId.tsx` (detail — out of MVP)

### Modify

- `packages/contracts/src/index.ts` — export new contracts
- `apps/api/src/admin/admin.controller.ts` — `GET users` (+ maybe `GET users/:id` later)
- `apps/api/src/admin/admin.module.ts` — provide/import users service deps (Db already global; SubscriptionModule optional)
- `apps/web/src/app/admin-nav.ts` — add `"/admin/users"` to union
- `apps/web/src/app/components/admin-sidebar-menu.tsx` — NAV entry (Users icon)
- `apps/web/src/app/api-client.ts` — `fetchAdminUsers`
- `apps/web/test/admin-nav-active.test.ts` — users prefix/exact cases
- `apps/web/src/routeTree.gen.ts` — regenerate via router plugin / `pnpm` web build

### Docs (only if shipping user-visible admin surface)

- `docs/system-architecture.md`, `docs/codebase-summary.md` — add `/admin/users` + endpoint

### Do not treat as directory

- Mongo `users` alone insufficient for full Clerk population
- `user_settings.currentBand` for Overall column

---

## Risks

1. **N+1 Clerk calls** — never `getUser` per row; reuse leaderboard batch-100 `getUserList` + optional short TTL cache.
2. **PII** — email in admin UI; feedback currently shows raw `userId` only (`admin-feedback-inbox.tsx:126`). Log carefully; admin-only gate already required.
3. **Pagination mismatch** — Clerk totalCount vs Mongo graded-user total; document which universe each sort/search mode uses.
4. **Incomplete Mongo `users`** — free users absent; plan column must default free when no subscription.
5. **Sort × search complexity** — email search (Clerk) vs sort by `lastGradedAt`/`overallBand` (Mongo) conflict; hybrid modes needed.
6. **Dummy/anonymous ids** — seed prefix / deleted Clerk users → Anonymous fallback (leaderboard pattern).
7. **No users.clerkId index** — if listing from `users`, add unique index in `ensure-indexes.service.ts`.
8. **Rate / cost** — Clerk Backend API quotas under large pages + search.

---

## Unresolved questions

1. Default list universe: all Clerk users vs graded-only vs paid-touched Mongo users?
2. Email search: Clerk query API vs client-side filter on current page only?
3. Sort keys for v1: createdAt (Clerk) / lastGradedAt / overallBand / plan status — which ship first?
4. Show unverified emails or only verified primary (grading-email fail-closed style)?
5. User detail route in same epic or defer?

---

## Status

**DONE_WITH_CONCERNS** — patterns and data sources clear; listing-universe + sort/search hybrid is the main product/design fork before cook. No abandoned stubs. No DataTable. Feedback inbox + AdminGuard + contracts pagination are the copy templates.
