---
phase: 2
title: "Update Profile Route"
status: pending
effort: "15m"
dependencies: [1]
---

# Phase 2: Update Profile Route

## Overview

Replace `<UserProfile>` import with the new `<CustomProfileForm>` in the profile route.

## Related Code Files

- Modify: `apps/web/src/routes/_app/profile.tsx`

## Implementation Steps

1. Remove `UserProfile` import from `@clerk/clerk-react`
2. Import `CustomProfileForm` from `../../app/components/custom-profile-form`
3. Replace `<UserProfile routing="hash" appearance={...} />` with `<CustomProfileForm />`
4. Keep `<UserSettingsForm />` below it (band score settings unchanged)

## Success Criteria

- [ ] Profile route renders custom form + user settings form
- [ ] No Clerk `<UserProfile>` component used anywhere
