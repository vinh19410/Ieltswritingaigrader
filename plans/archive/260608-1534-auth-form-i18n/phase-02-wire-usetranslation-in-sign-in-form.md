---
phase: 2
title: "Wire useTranslation in sign-in form"
status: done
priority: P2
effort: "20m"
dependencies: [1]
---

# Phase 2: Wire useTranslation in sign-in form

## Overview

Replace all hardcoded English strings in `custom-sign-in-form.tsx` with `t()` calls using the `auth:signIn` namespace keys added in Phase 1.

## Related Code Files

- Modify: `apps/web/src/app/components/auth/custom-sign-in-form.tsx`

## Implementation Steps

1. Add `useTranslation` import:
   ```ts
   import { useTranslation } from 'react-i18next'
   ```

2. Inside `CustomSignInForm`, add at the top of the function body:
   ```ts
   const { t } = useTranslation('auth')
   ```

3. Replace each hardcoded string with its `t()` equivalent:

| Hardcoded | Replace with |
|-----------|-------------|
| `"Welcome Back"` | `t('signIn.title')` |
| `"Sign in to your WriteBuddy account"` | `t('signIn.subtitle')` |
| `"Email"` (label) | `t('signIn.email')` |
| `"your.email@example.com"` (placeholder) | `t('signIn.emailPlaceholder')` |
| `"Password"` (label) | `t('signIn.password')` |
| `"Enter your password"` (placeholder) | `t('signIn.passwordPlaceholder')` |
| `"Forgot password?"` | `t('signIn.forgotPassword')` |
| `"Signing in..."` | `t('signIn.submitting')` |
| `"Sign In"` (button) | `t('signIn.submit')` |
| `"Or continue with"` | `t('signIn.orContinueWith')` |
| `"Continue with Google"` | `t('signIn.continueWithGoogle')` |
| `"Don't have an account? "` | `t('signIn.noAccount')` |
| `"Sign up"` (link) | `t('signIn.signUpLink')` |
| `"Please fill in all fields"` | `t('signIn.errors.fillAll')` |
| `"Please enter a valid email address"` | `t('signIn.errors.invalidEmail')` |
| `"Sign in failed. Please try again."` | `t('signIn.errors.signInFailed')` |
| `"Google sign in failed."` | `t('signIn.errors.googleFailed')` |

4. The `"Don't have an account?"` span + link pattern: replace the span text with `{t('signIn.noAccount')}{' '}` and the Button child with `{t('signIn.signUpLink')}`.

## Success Criteria

- [ ] No hardcoded English strings remain in `custom-sign-in-form.tsx`
- [ ] Form renders in Vietnamese when locale is `vi`
- [ ] Form renders in English when locale is `en`
- [ ] TypeScript compiles without errors
