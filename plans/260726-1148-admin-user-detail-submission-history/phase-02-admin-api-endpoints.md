---
phase: 2
title: "Admin API endpoints"
status: pending
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Admin API endpoints

## Overview

Expose three AdminGuard-protected endpoints: user profile, paginated submissions for target user, submission detail for target user. Reuse shared query helpers; resolve profile via Clerk + existing plan/grade enrichment patterns.

## Requirements

- Functional:
  - `GET /admin/users/:userId` → profile or 404
  - `GET /admin/users/:userId/submissions?page&limit` → paginated list for target
  - `GET /admin/users/:userId/submissions/:submissionId` → detail for target
- Functional: Non-admin → 403 (existing class guards)
- Non-functional: Do not add `userId` query to student submissions controller

## Architecture

```text
AdminController (+ Param routes)
  → AdminUsersService.getUser(userId)
  → AdminUsersService.listSubmissions(userId, page, limit)  // helpers
  → AdminUsersService.getSubmission(userId, submissionId) // helpers

AdminGuard / AuthGuard remain class-level
```

Route order: declare static `users` before param routes already true; add `:userId` and nested submissions under `users/:userId/...`.

## Related Code Files

- Modify: `apps/api/src/admin/admin.controller.ts`
- Modify: `apps/api/src/admin/admin-users.service.ts`
- Modify: `apps/api/src/admin/admin-users.service.test.ts`
- Optionally: small `admin-users-submissions.service.ts` if `admin-users.service.ts` exceeds ~200 LOC — prefer extend existing first

## Tests Before

1. Service tests: `getUser` 404 when Clerk missing; happy path maps list-item fields
2. Service tests: `listSubmissions` / `getSubmission` use target `userId` (fake db assertions)
3. Service tests: submission belonging to other user → NotFound

## Refactor

1. Implement `getUser`: try Clerk `users.getUser`; on Clerk **status 404**, fall back to Mongo-only profile shape used by graded list (`Anonymous` + plans/grades) when essays/grades exist; if neither Clerk nor Mongo identity → `NotFoundException`; on other Clerk errors → `BadGatewayException` (not 404). Add tests for 404 vs 502 vs Mongo fallback.
2. Wire list/detail via phase-1 helpers
3. Add controller routes with Zod parse + BadRequest on invalid query; Param validation
<!-- Updated: Red Team RT-A3/RT-F1/RT-F2 -->

## Tests After

1. Admin users service tests cover new methods
2. Existing admin users list tests still pass
3. Confirm student submissions controller source still has no `userId` query param

## Implementation Steps

1. Write failing admin service tests for get/list/detail
2. Implement service methods
3. Add controller endpoints
4. Run regression gate

## Todo

- [x] `getUser` + 404
- [x] list/detail submissions via helpers
- [x] Controller routes + query parse

## Success Criteria

- [x] Three endpoints return contracts-valid payloads under AdminGuard
- [x] Wrong-owner submission → 404
- [x] Missing Clerk user → 404
- [x] Student submissions API untouched

## Regression Gate

```bash
pnpm --filter @writebuddy/api test -- admin-users
pnpm --filter @writebuddy/api test -- admin.guard
```

## Risk Assessment

Clerk rate limits on detail page: single-user fetch only (acceptable). Nested route param naming must match Nest (`users/:userId/submissions/:submissionId`). Never map non-404 Clerk failures to NotFound.
