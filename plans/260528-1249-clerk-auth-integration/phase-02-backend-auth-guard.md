---
phase: 2
title: "Backend Auth Guard"
status: done
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Backend Auth Guard

## Overview

Create a NestJS Guard that verifies Clerk JWT from the Authorization header. Extract userId and attach to request object. Create an AuthModule to encapsulate auth logic.

## Architecture

```
Request → AuthGuard → verifyToken(jwt) → req.userId = sub → Controller
                   ↘ 401 Unauthorized (invalid/missing token)
```

## Related Code Files

- Create: `apps/api/src/auth/auth.module.ts`
- Create: `apps/api/src/auth/auth.guard.ts`
- Create: `apps/api/src/auth/user-id.decorator.ts`
- Modify: `apps/api/src/app.module.ts` (import AuthModule)

## Implementation Steps

1. Create `apps/api/src/auth/auth.guard.ts`:
   - Implement `CanActivate` interface
   - Extract Bearer token from `Authorization` header
   - Use `@clerk/backend` `verifyToken()` with the secret key
   - On success: attach `userId` (from token `sub` claim) to `request.userId`
   - On failure: throw `UnauthorizedException`

2. Create `apps/api/src/auth/user-id.decorator.ts`:
   - Custom param decorator `@UserId()` that reads `request.userId`

3. Create `apps/api/src/auth/auth.module.ts`:
   - Export the guard as a provider
   - Import ConfigModule for CLERK_SECRET_KEY access

4. Register AuthModule in AppModule imports

5. Guard is NOT applied globally — controllers opt-in via `@UseGuards(AuthGuard)`

## Success Criteria

- [ ] AuthGuard rejects requests without valid Bearer token (401)
- [ ] AuthGuard passes and attaches userId for valid Clerk JWT
- [ ] `@UserId()` decorator extracts userId in controller methods
- [ ] Typecheck passes
