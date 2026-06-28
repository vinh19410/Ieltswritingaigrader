---
type: brainstorm
date: 2026-06-04
slug: settings-to-profile-migration
---

# Brainstorm: Settings → Profile Migration

## Problem Statement

Current sidebar has a dedicated "Settings" nav item that leads to a page with only band score selects. User wants to:
1. Remove "Settings" from sidebar nav
2. Access profile/settings only via account menu dropdown
3. Convert the page into a Profile page with Clerk editable user info + band score settings

## Requirements

- **Expected output**: Profile page at `/profile` with Clerk `<UserProfile />` component + band score selects
- **Acceptance criteria**:
  - No "Settings" item in sidebar nav
  - Account menu dropdown shows "Profile" → navigates to `/profile`
  - Profile page renders Clerk UserProfile (avatar, name, email, password, sessions editable)
  - Band score selects (current + target) below Clerk section
  - "Current Band" stat remains in sidebar footer
- **Scope boundary**: No new fields beyond Clerk + existing band scores. No changes to API settings endpoints.
- **Constraints**: TanStack Router file-based routing, Clerk for auth/identity, existing shadcn/ui components
- **Touchpoints**:
  - `apps/web/src/app/components/app-sidebar-menu.tsx` — remove Settings nav item
  - `apps/web/src/app/components/account-menu.tsx` — rename Settings → Profile, update href
  - `apps/web/src/routes/_app/settings.tsx` → rename to `profile.tsx`
  - `apps/web/src/app/app-section-routes.ts` — update path
  - `apps/web/src/app/components/user-settings-form.tsx` — reuse as-is

## Chosen Approach

**Clerk `<UserProfile />` + custom band score section**

- Clerk's built-in component handles: avatar upload, name edit, email management, password, connected accounts, active sessions
- Band score selects remain as separate card below
- Layout: single column page, Clerk section on top, band scores below

## Changes Required

1. `app-sidebar-menu.tsx` — remove Settings nav item from items array
2. `account-menu.tsx` — change label "Settings" → "Profile", href `/settings` → `/profile`
3. Rename `routes/_app/settings.tsx` → `routes/_app/profile.tsx`
4. Update route content: render `<UserProfile />` + `<UserSettingsForm />`
5. `app-section-routes.ts` — update `/settings` → `/profile`
6. Regenerate route tree (automatic on dev server restart)

## Risks

- Clerk `<UserProfile />` has its own styling — may need `appearance` prop to match app's design system
- Breaking change for any bookmarked `/settings` URLs (low risk for this app stage)

## Next Steps

Create implementation plan with phases.
