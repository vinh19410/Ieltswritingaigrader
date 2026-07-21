---
title: "Phase 2: API MongoDB feedback persistence"
status: todo
---

# Phase 2: API MongoDB feedback persistence

## Overview

Implement authenticated `POST /feedback` NestJS module that validates shared contracts, derives `userId` from Clerk `AuthGuard`, inserts into MongoDB `feedback`, returns minimal `{ id }`, and ensures a descending `createdAt` index.

## Requirements

- [x] `FeedbackModule` registered in `AppModule`
- [x] `POST /feedback` requires `AuthGuard` + `@UserId()`
- [x] Body validated with `createFeedbackRequestSchema`; 400 on failure
- [x] Persist only: `userId`, `type`, `message`, `allowContact`, `context.path|locale|appVersion`, `createdAt` (server `new Date()`)
- [x] Return `{ id: insertedId.toString() }` with HTTP 201
- [x] Index: `feedback.createdAt` descending in `EnsureIndexesService`
- [x] Service unit tests with mocked `Db` / collection
- [x] Existing global `ThrottlerGuard` applies (no custom throttle unless needed)

## Related Code Files

- Create: `apps/api/src/feedback/feedback.module.ts`
- Create: `apps/api/src/feedback/feedback.controller.ts`
- Create: `apps/api/src/feedback/feedback.service.ts`
- Create: `apps/api/src/feedback/feedback.service.test.ts`
- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/api/src/database/ensure-indexes.service.ts`

## Architecture

Mirror `user-settings` / `email-leads` + auth from `shared-submissions`:

```
FeedbackController @Controller('feedback') @UseGuards(AuthGuard)
  Post() → parse body → service.create(userId, data)
FeedbackService @Inject(MONGO_DB)
  collection('feedback').insertOne({...})
```

### Document shape

```ts
{
  userId: string
  type: 'bug' | 'improvement' | 'grading_experience' | 'other'
  message: string
  allowContact: boolean
  context: {
    path?: string
    locale?: string
    appVersion?: string
  }
  createdAt: Date
}
```

Normalize context: drop empty strings; never store query strings or essay fields even if present.

## Implementation Steps (TDD)

1. Write `feedback.service.test.ts`:
   - inserts document with server `userId` + `createdAt`
   - uses client type/message/allowContact/context allowlist only
   - returns string id from `insertedId`
2. Implement service to pass tests.
3. Implement controller + module; register in `AppModule`.
4. Add `feedback` index `{ createdAt: -1 }` in `EnsureIndexesService`.
5. Run `pnpm --filter @writebuddy/api test` focused if possible, or full api tests; typecheck.

## Todo

- [x] Service tests (fail then pass)
- [x] Service + controller + module
- [x] AppModule import
- [x] Index ensure
- [x] API tests/typecheck green

## Success Criteria

- [x] Authenticated POST persists feedback with server identity/timestamp
- [x] Invalid body → 400
- [x] Unauthenticated → 401 via existing guard behavior
- [x] Index ensure includes feedback collection
- [x] Service unit tests pass

## Risk Assessment

- **Leakage:** never log full message in production logs unless existing pattern does; prefer id-only success logs.
- **Index failure:** same try/catch warn pattern as existing ensure-indexes.
- **Regression:** isolated module; low blast radius.
