---
phase: 1
title: "Implement Custom Profile Form"
status: pending
effort: "1h"
dependencies: []
---

# Phase 1: Implement Custom Profile Form

## Overview

Create a custom profile editing component at `apps/web/src/app/components/custom-profile-form.tsx` that uses Clerk's `useUser()` hook to read and update user profile fields.

## Requirements

- Display avatar (read-only), email (read-only), first name, last name as editable fields
- Use `user.update({ firstName, lastName })` from Clerk SDK to save changes
- Match existing form style (shadcn Card, Input, Label, Button — same as sign-up form)
- Show loading state while saving, toast on success/error
- Disable submit when no changes or while saving

## Architecture

- Clerk `useUser()` provides `user` object with `.update()` method
- No backend API changes needed — Clerk manages user profile data directly
- Component is self-contained, no new contracts or API client functions

## Related Code Files

- Create: `apps/web/src/app/components/custom-profile-form.tsx`
- Reference: `apps/web/src/app/components/auth/custom-sign-up-form.tsx` (style guide)
- Reference: `apps/web/src/app/components/user-settings-form.tsx` (Card pattern)

## Implementation Steps

1. Create `custom-profile-form.tsx` with:
   - `useUser()` hook to get current user data
   - Local state for `firstName`, `lastName` initialized from `user`
   - Submit handler calling `user.update({ firstName, lastName })`
   - Toast feedback via `sonner`
   - Avatar + email displayed as read-only info section at top
   - Form with Input fields for first/last name
   - Save button disabled when pristine or submitting

## Success Criteria

- [ ] Component renders user's current name and email
- [ ] Editing name fields and saving updates Clerk profile
- [ ] Toast shown on success/error
- [ ] Button disabled when no changes made
