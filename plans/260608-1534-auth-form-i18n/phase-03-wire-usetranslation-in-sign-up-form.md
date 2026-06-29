---
phase: 3
title: "Wire useTranslation in sign-up form"
status: done
priority: P2
effort: "25m"
dependencies: [1]
---

# Phase 3: Wire useTranslation in sign-up form

## Overview

Replace all hardcoded English strings in `custom-sign-up-form.tsx` with `t()` calls. The component has two render branches — the main sign-up form and the email verification step — both need to be wired.

## Related Code Files

- Modify: `apps/web/src/app/components/auth/custom-sign-up-form.tsx`

## Implementation Steps

1. Add `useTranslation` import:
   ```ts
   import { useTranslation } from 'react-i18next'
   ```

2. Inside `CustomSignUpForm`, add at the top of the function body:
   ```ts
   const { t } = useTranslation('auth')
   ```

3. **Verify step** (`step === "verify"` branch) — replace:

| Hardcoded | Replace with |
|-----------|-------------|
| `"Verify Your Email"` | `t('verify.title')` |
| `` `We sent a verification code to ${email}` `` | `t('verify.subtitle', { email })` |
| `"Verifying..."` | `t('verify.submitting')` |
| `"Verify Email"` (button) | `t('verify.submit')` |
| `"Resend code"` | `t('verify.resendCode')` |
| `"Back to sign up"` | `t('verify.backToSignUp')` |
| `"Please enter the full verification code"` | `t('verify.errors.incompleteCode')` |
| `"Verification failed. Please try again."` | `t('verify.errors.verifyFailed')` |
| `"Failed to resend code. Please try again."` | `t('verify.errors.resendFailed')` |

4. **Main sign-up form** branch — replace:

| Hardcoded | Replace with |
|-----------|-------------|
| `"Create Account"` (title) | `t('signUp.title')` |
| `"Start your IELTS journey..."` | `t('signUp.subtitle')` |
| `"First Name"` (label) | `t('signUp.firstName')` |
| `"First name"` (placeholder) | `t('signUp.firstNamePlaceholder')` |
| `"Last Name"` (label) | `t('signUp.lastName')` |
| `"Last name"` (placeholder) | `t('signUp.lastNamePlaceholder')` |
| `"Email"` (label) | `t('signUp.email')` |
| `"your.email@example.com"` (placeholder) | `t('signUp.emailPlaceholder')` |
| `"Password"` (label) | `t('signUp.password')` |
| `"Create a strong password"` (placeholder) | `t('signUp.passwordPlaceholder')` |
| `"Must be at least 8 characters long"` | `t('signUp.passwordHint')` |
| `"Confirm Password"` (label) | `t('signUp.confirmPassword')` |
| `"Confirm your password"` (placeholder) | `t('signUp.confirmPasswordPlaceholder')` |
| `"I agree to the Terms of Service..."` | `t('signUp.terms')` |
| `"Creating account..."` | `t('signUp.submitting')` |
| `"Create Account"` (button) | `t('signUp.submit')` |
| `"Or continue with"` | `t('signUp.orContinueWith')` |
| `"Continue with Google"` | `t('signUp.continueWithGoogle')` |
| `"Already have an account? "` | `t('signUp.hasAccount')` |
| `"Sign in"` (link) | `t('signUp.signInLink')` |
| `"Please fill in all fields"` | `t('signUp.errors.fillAll')` |
| `"Please enter a valid email address"` | `t('signUp.errors.invalidEmail')` |
| `"Password must be at least 8 characters long"` | `t('signUp.errors.passwordLength')` |
| `"Passwords do not match"` | `t('signUp.errors.passwordMismatch')` |
| `"Please accept the terms and conditions"` | `t('signUp.errors.acceptTerms')` |
| `"Sign up failed. Please try again."` | `t('signUp.errors.signUpFailed')` |
| `"Google sign up failed."` | `t('signUp.errors.googleFailed')` |

## Success Criteria

- [ ] No hardcoded English strings remain in `custom-sign-up-form.tsx` (both form and verify branches)
- [ ] Verify step subtitle correctly interpolates email via `{{email}}`
- [ ] Form renders in Vietnamese when locale is `vi`
- [ ] TypeScript compiles without errors
