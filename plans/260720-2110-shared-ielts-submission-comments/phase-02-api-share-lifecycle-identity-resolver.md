---
phase: 2
title: "API share lifecycle (atomic)"
status: pending
priority: P1
effort: "0.5d"
dependencies: [1]
---

# Phase 2: API share lifecycle (atomic)

## Overview

Owner share enable/disable/get endpoints with Mongo indexes and **atomic** state transitions. Identity for comments is **not** extracted here (phase 3 uses inline Clerk `getUser`).

## Requirements

- Functional:
  - `GET /submissions/:submissionId/share` → current state for owner only
  - `PUT /submissions/:submissionId/share` body `{ enabled: boolean }`
  - Ownership: essay must exist with matching `userId` else 404
  - Enable creates share row if missing; sets `status=active`, mints token if new or if previously disabled (always rotate on transition disabled→active)
  - Disable sets `status=disabled`; does not delete comments
  - Active enable when already active: idempotent return current token (do **not** rotate on repeated enable)
  - **Atomicity:** use conditional `findOneAndUpdate` (status filter) so concurrent double-enable cannot mint two tokens; on unique `submissionId` E11000 re-read existing doc
- Non-functional:
  - AuthGuard on all endpoints
  - Indexes created via `EnsureIndexesService`
  - Module ownership: `SharedSubmissionsModule` owns collection ops; `SubmissionsController` may delegate but Shared must **not** import SubmissionsModule (avoid circular DI)
  - No secrets in logs

## Architecture

### Data: `submission_shares`

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | shareId for comments FK |
| `shareToken` | string | unique, opaque |
| `submissionId` | ObjectId | unique, essays._id |
| `ownerUserId` | string | Clerk user id |
| `status` | `active` \| `disabled` | |
| `createdAt` / `updatedAt` | Date | |

### Endpoints placement

Prefer extending `SubmissionsController` + `SubmissionsService` for owner share (keeps ownership next to submissions) **or** thin controller methods that delegate to `SharedSubmissionsService`. Choose one module boundary; avoid circular deps.

Recommended:

- New `SharedSubmissionsModule` owning collections + token logic
- `SubmissionsController` injects service for owner routes **or** put owner routes on `SharedSubmissionsController` under path `submissions/:submissionId/share` with careful route order (static `share` under param)

Nest route order: register `GET :id/share` carefully relative to `GET :id`.

## Related Code Files

- Create: `apps/api/src/shared-submissions/shared-submissions.module.ts`
- Create: `apps/api/src/shared-submissions/shared-submissions.service.ts`
- Create: `apps/api/src/shared-submissions/shared-submissions.service.test.ts`
- Create: `apps/api/src/shared-submissions/share-token.ts` (if not in phase 1)
- Modify: `apps/api/src/submissions/submissions.controller.ts` (owner share routes) **or** controller in shared module with path `submissions/:submissionId/share`
- Modify: `apps/api/src/submissions/submissions.module.ts` / `app.module.ts`
- Modify: `apps/api/src/database/ensure-indexes.service.ts`
- Reference: `apps/api/src/submissions/submissions.service.ts` ownership pattern
- Reference: `apps/api/src/payment/payment.service.ts` conditional `findOneAndUpdate` pattern

## Implementation Steps (TDD)

1. Write service tests: not found wrong owner; enable creates token; disable; re-enable rotates; double enable same token; concurrent enable only one token (simulate race via sequential conditional updates).
2. Implement collections + **atomic** service methods.
3. Wire controller + AuthGuard + Zod `safeParse` body validation (grading/payment pattern).
4. Register module + indexes. No leaderboard refactor.

## Success Criteria

- [ ] Owner GET/PUT share work with AuthGuard
- [ ] Token rotate only on re-enable from disabled
- [ ] Atomic transitions; no dual-token race
- [ ] Unique indexes on token + submissionId
- [ ] Unit tests cover lifecycle matrix

<!-- Updated: Red Team - drop identity extract; atomic lifecycle -->

## Risk Assessment

- Nest route conflicts with `GET :id` → use explicit `@Get(':id/share')` / `@Put(':id/share')` after other static routes if any.
- Unique `submissionId` means one share doc per essay — correct for MVP.
- Identity extract pulls Clerk secret dependency into auth module — ensure module imports ConfigModule (global already).

## Tests / Validation

```bash
pnpm --filter @writebuddy/contracts build
node --import tsx --test apps/api/src/shared-submissions/*.test.ts
# if leaderboard tests exist after extract:
node --import tsx --test apps/api/src/leaderboard/*.test.ts apps/api/src/auth/*.test.ts
pnpm --filter @writebuddy/api typecheck
```

Follow existing API style (`node --import tsx --test`, see `apps/api` `test:grading` script). Optional: add `test:shared-submissions` script mirroring grading.

<!-- Updated: Validation Session 1 - real API test runner commands -->
