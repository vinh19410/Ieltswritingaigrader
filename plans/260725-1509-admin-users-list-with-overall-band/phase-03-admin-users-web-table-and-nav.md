---
phase: 3
title: "Web table + nav"
status: pending
priority: P1
effort: "4h"
dependencies: [1, 2]
---

# Phase 3: Web table + nav

## Overview

Thêm nav Users, route `/admin/users`, và table UI (search + sort + pagination) clone pattern Feedback inbox. Cập nhật docs admin surface.

## Requirements

- Functional: sidebar item Users; table columns; search input; sort select; Prev/Next; loading/error states
- Non-functional: reuse shadcn Table/Card/Input/Select/Button; AdminGate unchanged; regenerate route tree

## Architecture

```text
admin-nav + AdminSidebarMenu NAV
  → routes/admin/users.tsx
  → AdminUsersList (TanStack Query)
  → fetchAdminUsers(api-client)
```

## Related Code Files

- Create: `apps/web/src/routes/admin/users.tsx`
- Create: `apps/web/src/app/components/admin-users-list.tsx`
- Modify: `apps/web/src/app/admin-nav.ts` — extend `to` union with `"/admin/users"`
- Modify: `apps/web/src/app/components/admin-sidebar-menu.tsx` — NAV entry (Users icon, e.g. `Users` from lucide)
- Modify: `apps/web/src/app/api-client.ts` — `fetchAdminUsers`
- Modify: `apps/web/test/admin-nav-active.test.ts`
- Modify: `apps/web/src/routeTree.gen.ts` (via router codegen / web build)
- Modify: `docs/system-architecture.md`, `docs/codebase-summary.md` — mention `/admin/users` + endpoint

## Implementation Steps

1. Extend `AdminNavItem.to` and sidebar NAV: `{ to: "/admin/users", label: "Users", exact: false }` (prefix active for future detail).

2. Add `fetchAdminUsers({ page, limit, q, sort }, { signal })` → `GET ${API}/admin/users?...` with same error handling as feedback.

3. Route file thin wrapper like feedback.tsx → `<AdminUsersList />`.

4. `AdminUsersList`:
   - State: page, q (debounced 300ms or Apply button — prefer **Apply/Search button** KISS), sort select
   - Query key: `["admin","users",{ page, limit, q, sort }]`
   - Columns: Name (displayName + truncated userId), Email, Plan (tier + status badge), Overall (band or —), Last graded (locale string or —)
   - Show `universe` hint in header if API returns it (“All accounts” vs “Users with grades”)
   - Prev/Next like feedback inbox
   - Empty state copy

5. Tests: nav active for `/admin/users` and nested prefix; Usage still exact-only on `/admin`.

6. Docs: one paragraph each in architecture + codebase-summary under admin section.

7. Manual smoke: admin allowlisted user sees table; non-admin redirected.

## Success Criteria

- [x] `/admin/users` reachable from sidebar
- [x] Table shows EXPANSION columns including overall + last graded
- [x] Search + sort controls call API with query params
- [x] Nav active tests updated and pass
- [x] Web typecheck passes
- [x] Docs mention new surface

## Risk Assessment

- routeTree.gen stale — run web build/codegen before commit
- Debounced search racing pages — reset page to 1 when q/sort changes
- Wide table on mobile — horizontal scroll OK (same as feedback); desktop check ≥1024px
- Stretch user detail: do **not** add `users.$userId` route in this phase
