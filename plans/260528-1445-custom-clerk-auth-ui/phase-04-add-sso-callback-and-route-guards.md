---
phase: 4
title: Add SSO Callback and Route Guards
status: completed
priority: P1
effort: 1h
dependencies:
  - 2
  - 3
---

# Phase 4: Add SSO Callback and Route Guards

## Overview

Add the SSO callback route required for OAuth redirect flows, and ensure route guards properly redirect unauthenticated users from protected pages to `/sign-in`.

## Requirements

- `/sso-callback` route handles OAuth redirect completion
- Protected routes (`/submit`) redirect to `/sign-in` when unauthenticated
- Auth pages redirect to `/questions` when already authenticated (handled in Phase 1 layout)
- Clean loading state while Clerk processes OAuth callback

## Architecture

```
_auth/sso-callback.tsx
  └── <AuthenticateWithRedirectCallback /> from @clerk/clerk-react

_app.tsx (layout)
  └── beforeLoad: check auth, redirect if needed for /submit
```

## Related Code Files

- Create: `apps/web/src/routes/_auth/sso-callback.tsx`
- Modify: `apps/web/src/routes/_app/submit.tsx` — add auth guard (redirect to /sign-in if not signed in)

## Implementation Steps

1. Create `apps/web/src/routes/_auth/sso-callback.tsx`:
   - Import `AuthenticateWithRedirectCallback` from `@clerk/clerk-react`
   - Render with loading spinner/skeleton
   - Route path: `/_auth/sso-callback`

2. Update `apps/web/src/routes/_app/submit.tsx`:
   - Add `beforeLoad` or component-level check using `useAuth()`
   - If `!isSignedIn`, redirect to `/sign-in`
   - This maintains the existing "partial access" UX decision (browse questions freely, auth required to submit)

3. Verify OAuth flow end-to-end:
   - Click Google → Clerk OAuth → redirect to `/sso-callback` → process → redirect to `/questions`

4. Ensure returnUrl pattern works:
   - User on `/submit` (unauthenticated) → redirect to `/sign-in?returnUrl=/submit`
   - After sign-in → redirect back to `/submit`

4. Run typecheck

## Success Criteria

- [ ] OAuth sign-in via Google completes successfully through `/sso-callback`
- [ ] OAuth sign-up via Google completes successfully through `/sso-callback`
- [ ] Unauthenticated users on `/submit` redirect to `/sign-in?returnUrl=/submit`
- [ ] After sign-in from `/submit` redirect, user lands back on `/submit`
- [ ] No console errors during OAuth callback processing
- [ ] Typecheck passes

## Risk Assessment

- Google OAuth must be enabled in Clerk Dashboard
- If provider not configured, Google button should be hidden or show helpful error
- SSO callback route must be under `_auth` layout (no sidebar)
