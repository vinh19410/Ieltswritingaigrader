---
phase: 1
title: "Contracts + shared submission queries"
status: pending
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Contracts + shared submission queries

## Overview

Add admin profile + admin submissions query contracts; extract shared Mongo list/detail query helpers so student and admin paths share one aggregation/detail load path.

## Requirements

- Functional: `AdminUserDetail` (= list item fields); `adminUserSubmissionsListQuerySchema` (`page`/`limit` clamp like student/feedback)
- Functional: Shared helpers return `PaginatedResponse<SubmissionListItem>` and `SubmissionDetail` for a given `userId`
- Non-functional: No change to student HTTP contracts; helpers are pure/Db-injected callables, not new Nest controllers

## Architecture

```text
packages/contracts admin-users-contracts
  → AdminUserDetail / query schemas

apps/api/src/submissions/submission-query-helpers.ts (new)
  → listSubmissionsForUser(db, userId, page, limit)
  → getSubmissionForUser(db, userId, submissionId)

SubmissionsService.findAll / findOne → thin wrappers over helpers
```

## Related Code Files

- Modify: `packages/contracts/src/admin-users-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (if new exports needed)
- Modify: `packages/contracts/test/admin-users-contracts.test.ts`
- Create: `apps/api/src/submissions/submission-query-helpers.ts`
- Create: `apps/api/src/submissions/submission-query-helpers.test.ts` (or extend existing submissions specs)
- Modify: `apps/api/src/submissions/submissions.service.ts` (delegate to helpers)

## Tests Before

1. Extend contracts tests: parse/reject admin submissions query; accept profile shape matching `AdminUserListItem`
2. Add helper unit tests with fake collection/db: list filters `{ userId }`, pagination math, invalid ObjectId → not found, wrong userId ownership → not found

## Refactor

1. Add schemas/types to contracts
2. Extract aggregation + `findOne` body from `SubmissionsService` into helpers
3. Point `SubmissionsService` at helpers (behavior-preserving)

## Tests After

1. Existing submissions-related specs still pass
2. New helper ownership/pagination tests pass

## Implementation Steps

1. Write failing contracts tests for new schemas
2. Implement schemas (`adminUserDetailSchema` can be `adminUserListItemSchema` alias; `adminUserSubmissionsListQuerySchema` with page≥1, limit 1..50 default 10)
3. Write failing helper ownership/pagination tests
4. Extract helpers; wire `SubmissionsService`
5. Run regression gate

## Todo

- [x] Contracts schemas + tests
- [x] Shared helpers + tests
- [x] SubmissionsService delegates without behavior change

## Success Criteria

- [x] Contracts tests green for new schemas
- [x] Helper tests prove target-user filter + 404 on mismatch
- [x] Student `SubmissionsService` still returns same shapes

## Regression Gate

```bash
pnpm --filter @writebuddy/contracts test -- admin-users-contracts
pnpm --filter @writebuddy/api test -- submission-query-helpers
pnpm --filter @writebuddy/api test -- submissions
```

## Risk Assessment

Extraction miss on `findByQuestion` is OK this phase (admin does not need by-question). Keep rewrite cache load inside detail helper to preserve student `findOne` behavior.
