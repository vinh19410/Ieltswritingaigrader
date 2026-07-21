---
phase: 1
title: "Update navigation and route structure"
status: done
priority: P2
effort: "15m"
dependencies: []
---

# Phase 1: Update navigation and route structure

## Overview

Remove "Settings" from sidebar nav items, update account menu dropdown to show "Profile" linking to `/profile`, update `AppSection` type and route mapping, rename route file.

## Related Code Files

- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Modify: `apps/web/src/app/components/account-menu.tsx`
- Modify: `apps/web/src/app/app-section-routes.ts`
- Delete: `apps/web/src/routes/_app/settings.tsx`
- Create: `apps/web/src/routes/_app/profile.tsx` (placeholder, filled in phase 2)

## Implementation Steps

1. **`app-sidebar-menu.tsx`**
   - Remove the `{ value: "settings", label: "Settings", ... }` entry from `navigationItems` array
   - Remove `Settings` icon import from lucide-react

2. **`account-menu.tsx`**
   - Change icon import from `Settings` to `User` (from lucide-react)
   - Change navigate target from `/settings` to `/profile`
   - Change label from "Settings" to "Profile"

3. **`app-section-routes.ts`**
   - Replace `"settings"` with `"profile"` in the `AppSection` type union
   - Replace `settings: "/settings"` with `profile: "/profile"` in `APP_SECTION_ROUTES`

4. **Route file**
   - Delete `apps/web/src/routes/_app/settings.tsx`
   - Create `apps/web/src/routes/_app/profile.tsx` (minimal placeholder, content in phase 2)

5. **Verify** — run `pnpm run typecheck` to catch any remaining references to old `"settings"` section

## Success Criteria

- [ ] No "Settings" item visible in sidebar nav
- [ ] Account menu shows "Profile" item navigating to `/profile`
- [ ] TypeScript compiles without errors
- [ ] No remaining references to `/settings` route in web app code
