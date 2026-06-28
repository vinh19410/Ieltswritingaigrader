---
title: Custom Clerk Auth UI with Standalone Pages
description: >-
  Replace Clerk built-in SignIn/SignUp components with custom UI using Clerk SDK
  hooks, render on standalone full-page routes outside the app shell
status: completed
priority: P1
branch: main
tags:
  - auth
  - clerk
  - custom-ui
  - frontend
blockedBy:
  - 260528-1249-clerk-auth-integration
blocks: []
created: '2026-05-28T07:50:59.344Z'
createdBy: 'ck:plan'
source: skill
---

# Custom Clerk Auth UI with Standalone Pages

## Overview

Replace the current Clerk built-in `<SignIn />` and `<SignUp />` components with custom-designed UI (referencing Figma templates in `Ieltswritingaigraderfigma/src/app/components/SignIn.tsx` and `SignUp.tsx`). Auth pages render as standalone full-page routes (outside the sidebar app shell) instead of inside the right-panel frame.

## Key Decisions

- Use `useSignIn()` and `useSignUp()` hooks from `@clerk/clerk-react` (Core 2 API, v5.x)
- Auth pages render outside `AppShell` — pathless layout route `_auth` (URLs stay `/sign-in`, `/sign-up`)
- Custom UI matches Figma template design (gradient background, card-based form)
- OAuth: Google only (no Facebook) — via `signIn.authenticateWithRedirect()`
- SSO callback route required for OAuth redirect flow
- Email verification: OTP input (6-digit code, using existing `input-otp` package)
- Redirect: sign-up → `/questions`, sign-in → returnUrl (or `/questions` fallback)

## Design Reference

- Sign In: `Ieltswritingaigraderfigma/src/app/components/SignIn.tsx` — email/password + Google/Facebook OAuth + forgot password link
- Sign Up: `Ieltswritingaigraderfigma/src/app/components/SignUp.tsx` — name/email/password/confirm + terms checkbox + Google/Facebook OAuth + email verification

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Create Standalone Auth Layout](./phase-01-create-standalone-auth-layout.md) | Completed |
| 2 | [Implement Custom Sign-In Page](./phase-02-implement-custom-sign-in-page.md) | Completed |
| 3 | [Implement Custom Sign-Up Page](./phase-03-implement-custom-sign-up-page.md) | Completed |
| 4 | [Add SSO Callback and Route Guards](./phase-04-add-sso-callback-and-route-guards.md) | Completed |

## Dependencies

- Clerk auth integration already done (plan `260528-1249-clerk-auth-integration` — status: done)
- `@clerk/clerk-react` v5.x already installed
- Existing UI primitives: Card, Input, Label, Button, Separator, Checkbox, Alert from `apps/web/src/app/components/ui/`
- `lucide-react` for icons (already installed)

## Validation Log

### Session 1 — 2026-05-28
**Trigger:** Pre-implementation validation interview
**Questions asked:** 4

#### Questions & Answers

1. **[Architecture]** Auth route layout approach?
   - **Answer:** Pathless layout (`_auth`) — TanStack Router convention, URLs stay `/sign-in`, `/sign-up`
   - **Rationale:** Clean URL structure, proper layout separation without URL prefix

2. **[OAuth]** Which OAuth providers?
   - **Answer:** Google only
   - **Rationale:** Simpler, most users prefer Google OAuth

3. **[UX Flow]** Post-auth redirect behavior?
   - **Answer:** Mixed — sign-up → `/questions`, sign-in → returnUrl (fallback `/questions`)
   - **Rationale:** Sign-in users likely came from a specific page; sign-up users start fresh

4. **[Verification]** Email verification input method?
   - **Answer:** OTP input component (6-digit, existing `input-otp` package)
   - **Rationale:** Better UX, package already installed

#### Confirmed Decisions
- Layout: pathless `_auth` route group
- OAuth: Google only
- Redirect: returnUrl pattern for sign-in, fixed `/questions` for sign-up
- Verification: InputOTP component from `input-otp`
