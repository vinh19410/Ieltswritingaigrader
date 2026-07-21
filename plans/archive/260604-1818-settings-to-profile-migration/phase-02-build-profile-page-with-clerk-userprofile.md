---
phase: 2
title: "Build profile page with Clerk UserProfile"
status: done
priority: P2
effort: "20m"
dependencies: [1]
---

# Phase 2: Build profile page with Clerk UserProfile

## Overview

Build the `/profile` page content with Clerk's `<UserProfile />` component for editable user info (avatar, name, email, password, sessions) and the existing `<UserSettingsForm />` for band score selects.

## Related Code Files

- Modify: `apps/web/src/routes/_app/profile.tsx`
- Read (reuse): `apps/web/src/app/components/user-settings-form.tsx`

## Implementation Steps

1. **`profile.tsx` route**
   - Import `UserProfile` from `@clerk/clerk-react`
   - Import `UserSettingsForm` from app components
   - Layout: single column, max-w-3xl, space-y-6
   - Section 1: `<UserProfile />` with `appearance` prop to constrain width and remove Clerk's default card shadow
   - Section 2: `<UserSettingsForm />` (existing band score selects)

2. **Clerk UserProfile styling**
   - Use `appearance={{ elements: { rootBox: "w-full", card: "shadow-none w-full" } }}` to fit within page layout
   - If Clerk component has its own page wrapper, use `routing="hash"` or inline mode

3. **Verify** — run `pnpm run typecheck` and visually confirm layout renders correctly

## Success Criteria

- [ ] Profile page renders Clerk UserProfile (editable avatar, name, email, password)
- [ ] Band score selects appear below Clerk section
- [ ] Page is accessible from account menu dropdown only
- [ ] Layout is visually consistent with app design (single column, constrained width)
- [ ] TypeScript compiles without errors
