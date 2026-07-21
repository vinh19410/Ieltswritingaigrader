---
phase: 3
title: Implement Custom Sign-Up Page
status: completed
priority: P1
effort: 2h
dependencies:
  - 1
---

# Phase 3: Implement Custom Sign-Up Page

## Overview

Replace Clerk's built-in `<SignUp />` component with a custom two-step form using `useSignUp()` hook. Step 1: registration form. Step 2: email verification code input. UI matches Figma template (`Ieltswritingaigraderfigma/src/app/components/SignUp.tsx`).

## Requirements

- Full name, email, password, confirm password fields
- Password strength hint (min 8 chars)
- Show/hide password toggles
- Terms & conditions checkbox (required)
- Google OAuth button
- Email verification step (6-digit OTP input using `input-otp` package)
- Error display for validation failures
- "Already have an account? Sign in" link
- Loading states during submission
- Redirect to `/questions` on success

## Architecture

```
_auth/sign-up.tsx (route)
  └── imports custom-sign-up-form.tsx (component)
        ├── Step 1: Registration form
        └── Step 2: Email verification (OTP input)
              └── uses useSignUp() hook
              └── uses useNavigate()
```

## Related Code Files

- Create: `apps/web/src/app/components/auth/custom-sign-up-form.tsx`
- Modify: `apps/web/src/routes/_auth/sign-up.tsx` — use custom component

## Implementation Steps

1. Create `apps/web/src/app/components/auth/custom-sign-up-form.tsx`:
   - Use `useSignUp()` hook: `{ isLoaded, signUp, setActive }`
   - State: step ('form' | 'verify'), name, email, password, confirmPassword, showPassword, showConfirmPassword, agreedToTerms, code, error, isSubmitting
   - Client-side validation before Clerk call:
     - All fields required
     - Email contains @
     - Password >= 8 chars
     - Passwords match
     - Terms accepted
   - `handleSignUp`:
     ```
     signUp.create({ firstName: name.split(' ')[0], lastName: name.split(' ').slice(1).join(' '), emailAddress: email, password })
     signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
     setStep('verify')
     ```
   - `handleVerify`:
     ```
     signUp.attemptEmailAddressVerification({ code })
     if result.status === 'complete' → setActive({ session }) → navigate('/questions')
     ```
   - `handleGoogleSignUp()`:
     ```
     signUp.authenticateWithRedirect({
       strategy: 'oauth_google',
       redirectUrl: '/sso-callback',
       redirectUrlComplete: '/questions'
     })
     ```
   - Error handling: catch ClerkAPIResponseError
   - Step 1 UI: Card with form fields (User, Mail, Lock icons), password hint, terms checkbox, Google OAuth button
   - Step 2 UI: Card with InputOTP component (6-digit, from `input-otp` package), resend code button, back button

2. Update `apps/web/src/routes/_auth/sign-up.tsx`:
   - Import and render `CustomSignUpForm`
   - Remove Clerk `<SignUp />` import

3. Run typecheck to verify

## Success Criteria

- [ ] Registration form collects name/email/password with validation
- [ ] Email verification step shows after successful registration
- [ ] OTP code verification completes sign-up
- [ ] Google OAuth button triggers Clerk redirect flow
- [ ] Error messages display for validation/API failures
- [ ] Terms checkbox required before submission
- [ ] Redirect to `/questions` after successful verification
- [ ] "Resend code" functionality works
- [ ] Link to sign-in page works
