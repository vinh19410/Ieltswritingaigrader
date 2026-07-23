---
phase: 1
title: "AdminGuard allowlist + harden usage-stats"
status: completed
priority: P1
effort: "3-5h"
dependencies: []
---

# Phase 1: AdminGuard allowlist + harden usage-stats

## Overview

Add fail-closed admin allowlist config and `AdminGuard`. Attach it to the existing admin usage-stats controller so signed-in non-admins can no longer read AI cost aggregates.

## Requirements

- Functional:
  - Parse `ADMIN_USER_IDS` CSV into a Set of trimmed Clerk user ids
  - Empty/missing env → empty Set (no admins)
  - `AdminGuard` requires `request.userId` (set by `AuthGuard`) and membership in Set; else `ForbiddenException` (403)
  - `AiUsageStatsController` uses `@UseGuards(AuthGuard, AdminGuard)`
- Non-functional:
  - Fail-closed by default
  - No allowlist leakage in error messages

## Architecture

```text
ConfigService.get('ADMIN_USER_IDS')
  → parseAdminUserIds(csv) → Set<string>
AuthGuard (userId) → AdminGuard (membership) → controller
```

Prefer pure `parseAdminUserIds` helper for unit testing without Nest DI complexity. Guard can inject `ConfigService` and build the Set in constructor (re-read optional; constructor snapshot is fine for process env).

## Related Code Files

- Create: `apps/api/src/auth/admin-user-ids.ts` (parse helper)
- Create: `apps/api/src/auth/admin.guard.ts`
- Create: `apps/api/src/auth/admin.guard.test.ts` and/or `admin-user-ids.test.ts`
- Modify: `apps/api/src/auth/auth.module.ts` (export AdminGuard)
- Modify: `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts` (add AdminGuard)
- Modify: root `.env.example` and `apps/api/.env.example` with `ADMIN_USER_IDS=` placeholder (empty)

## TDD steps

1. Write `parseAdminUserIds` tests:
   - `undefined` / `''` → empty Set
   - `'user_a, user_b'` → both ids
   - whitespace-only tokens ignored
   - single id
2. Write `AdminGuard` tests with mock ConfigService + ExecutionContext:
   - allowlisted userId → true
   - non-member → ForbiddenException
   - empty allowlist → ForbiddenException even if userId present
   - missing userId → ForbiddenException (or Unauthorized if preferred; **prefer Forbidden after AuthGuard** since AuthGuard already ran)
3. Implement helper + guard to green
4. Wire controller + module export
5. Smoke: typecheck API package if available

## Implementation Steps

1. Add pure parser `parseAdminUserIds(value?: string | null): Set<string>`
2. Implement `AdminGuard implements CanActivate`
3. Export from `AuthModule`
4. Update `AiUsageStatsController` **class-level** `@UseGuards(AuthGuard, AdminGuard)` (never method-only)
5. Add `ADMIN_USER_IDS=` to root `.env.example` and `apps/api/.env.example`

## Success Criteria

- [ ] Non-admin authenticated request to `GET /admin/usage-stats` → 403
- [ ] Allowlisted admin → 200 (existing stats behavior)
- [ ] Empty allowlist → 403 for all users
- [ ] Unit tests cover allow/deny/empty
- [ ] No secrets or full allowlist logged on deny

## Risk Assessment

- **Risk:** Guard order wrong / AdminGuard alone without AuthGuard → missing userId always 403. **Mitigation:** always compose AuthGuard first; document on controller.
- **Risk:** Hot-reload of env not reflected. **Acceptable** for v1 (restart required).
