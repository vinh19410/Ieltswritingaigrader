---
phase: 4
title: "Protect Routes and API Calls"
status: done
priority: P1
effort: "2h"
dependencies: [2, 3]
---

# Phase 4: Protect Routes and API Calls

## Overview

Protect the submit/grading flow (redirect unauthenticated users to sign-in only when submitting) and attach Clerk JWT to API requests that require auth. Questions browsing remains public.

## Architecture

```
Frontend:
  useAuth().getToken() → Authorization: Bearer <jwt> → API

Backend:
  POST /grading         → @UseGuards(AuthGuard) → requires auth
  GET /writing-questions → public (no guard)
  GET /writing-guide    → public (no guard)
```

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts` (attach Bearer token)
- Modify: `apps/web/src/routes/__root.tsx` (redirect if not signed in)
- Modify: `apps/api/src/grading/grading.controller.ts` (add AuthGuard + UserId)
- Modify: `apps/api/src/grading/grading.service.ts` (accept userId param)

## Implementation Steps

1. Modify `api-client.ts`:
   - Create a `getAuthHeaders()` helper that calls `useAuth().getToken()`
   - Since api-client is not a hook, use a token-injection pattern:
     - Export a `setTokenGetter(fn)` function
     - In app root, call `setTokenGetter(() => getToken())` from a component with `useAuth()`
   - All fetch calls include `Authorization: Bearer ${token}` when token available

2. Protect submit route only (partial access):
   - `/questions`, `/tracking`, `/drills`, `/plans` remain accessible without login
   - `/submit` route checks `useAuth().isSignedIn` — if not signed in, redirect to `/sign-in`
   - After sign-in, redirect back to `/submit` (Clerk's `afterSignInUrl`)
   - `/sign-in` and `/sign-up` are public routes

3. Apply AuthGuard to grading endpoint:
   - Add `@UseGuards(AuthGuard)` to `GradingController.submitGrading()`
   - Add `@UserId() userId: string` parameter
   - Pass userId to `GradingService.gradeEssay()`

4. Update `GradingService.gradeEssay()`:
   - Accept `userId` as second parameter
   - Include `userId` in essay document insert
   - Include `userId` in grading_results document insert

## Success Criteria

- [ ] Unauthenticated users can browse questions freely
- [ ] Unauthenticated users redirected to `/sign-in` when accessing `/submit`
- [ ] API calls to POST /grading include Bearer token
- [ ] `POST /grading` returns 401 without valid token
- [ ] `POST /grading` succeeds with valid token and stores userId
- [ ] `GET /writing-questions` remains public (no auth required)
- [ ] `GET /writing-guide` remains public (no auth required)
- [ ] Typecheck passes
