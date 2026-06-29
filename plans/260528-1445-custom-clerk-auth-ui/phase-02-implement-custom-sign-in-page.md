---
phase: 2
title: Implement Custom Sign-In Page
status: completed
priority: P1
effort: 2h
dependencies:
  - 1
---

# Phase 2: Implement Custom Sign-In Page

## Overview

Replace Clerk's built-in `<SignIn />` component with a custom form using `useSignIn()` hook. UI matches the Figma template (`Ieltswritingaigraderfigma/src/app/components/SignIn.tsx`).

## Requirements

- Email/password sign-in form
- Show/hide password toggle
- Error display for invalid credentials
- Google OAuth button only (no Facebook)
- "Forgot password?" link (Clerk handles reset flow)
- "Don't have an account? Sign up" link to `/sign-up`
- Loading states during submission
- Redirect to returnUrl (from query param) or `/questions` fallback on success

## Architecture

```
_auth/sign-in.tsx (route)
  └── imports custom-sign-in-form.tsx (component)
        └── uses useSignIn() hook from @clerk/clerk-react
        └── uses useNavigate() from @tanstack/react-router
```

## Related Code Files

- Create: `apps/web/src/app/components/auth/custom-sign-in-form.tsx`
- Modify: `apps/web/src/routes/_auth/sign-in.tsx` — use custom component

## Implementation Steps

1. Create `apps/web/src/app/components/auth/custom-sign-in-form.tsx`:
   - Use `useSignIn()` hook: `{ isLoaded, signIn, setActive }`
   - Use `useNavigate()` for post-auth redirect
   - State: email, password, showPassword, error, isSubmitting
   - `handleEmailPasswordSubmit`:
     ```
     signIn.create({ identifier: email, password })
     if result.status === 'complete' → setActive({ session }) → navigate(returnUrl || '/questions')
     ```
   - `handleGoogleSignIn()`:
     ```
     signIn.authenticateWithRedirect({
       strategy: 'oauth_google',
       redirectUrl: '/sso-callback',
       redirectUrlComplete: returnUrl || '/questions'
     })
     ```
   - Error handling: catch ClerkAPIResponseError, display first error message
   - Read `returnUrl` from route search params (e.g. `/sign-in?returnUrl=/submit`)
   - UI: Card with gradient background, GraduationCap icon, form fields with icons (Mail, Lock, Eye/EyeOff), Google OAuth button with SVG icon, separator "Or continue with"

2. Update `apps/web/src/routes/_auth/sign-in.tsx`:
   - Import and render `CustomSignInForm`
   - Remove Clerk `<SignIn />` import

3. Run typecheck to verify

## Success Criteria

- [ ] Email/password sign-in works with custom UI
- [ ] Google OAuth button triggers Clerk redirect flow
- [ ] Error messages display for wrong credentials
- [ ] Password visibility toggle works
- [ ] Redirect to returnUrl (or `/questions` fallback) after successful sign-in
- [ ] Loading state shown during submission
- [ ] Link to sign-up page works
