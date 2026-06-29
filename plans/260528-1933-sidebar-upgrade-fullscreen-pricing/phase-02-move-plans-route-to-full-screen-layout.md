---
phase: 2
title: "Move plans route to full-screen layout"
status: done
priority: P2
effort: "30m"
dependencies: [1]
---

# Phase 2: Move plans route to full-screen layout

## Overview

Move `/plans` from the `_app` layout group (which includes sidebar) to a new `_fullscreen` layout group that renders content without sidebar, filling the entire viewport. Add a back button to return to the app.

## Requirements

- Functional: `/plans` renders `SubscriptionPlans` full-screen without sidebar. Back button returns to previous page.
- Non-functional: Smooth transition. No layout shift. Consistent with existing layout group pattern (`_auth` for auth pages).

## Architecture

New layout group `_fullscreen` (similar to `_auth`):
```
routes/
├── _app.tsx          (sidebar shell)
├── _app/...          (sidebar pages)
├── _auth.tsx         (auth layout)
├── _auth/...         (auth pages)
├── _fullscreen.tsx   (full-screen layout, no sidebar)
└── _fullscreen/
    └── plans.tsx     (pricing page)
```

`_fullscreen.tsx` layout: minimal wrapper with optional back navigation, content fills viewport.

## Related Code Files

- Delete: `apps/web/src/routes/_app/plans.tsx`
- Create: `apps/web/src/routes/_fullscreen.tsx` (layout component)
- Create: `apps/web/src/routes/_fullscreen/plans.tsx` (pricing route)
- Modify: `apps/web/src/app/components/SubscriptionPlans.tsx` (ensure `onBack` prop works for navigation)

## Implementation Steps

1. Create `apps/web/src/routes/_fullscreen.tsx`:
   - Simple layout with `<Outlet />`, full viewport, optional header with back button.
   - Minimal chrome: just a back arrow + app name in a slim header.
2. Create `apps/web/src/routes/_fullscreen/plans.tsx`:
   - Route component renders `SubscriptionPlans` with `onBack={() => navigate({ to: "/questions" })}`.
   - Wrap in padding/max-width container for readability.
3. Delete `apps/web/src/routes/_app/plans.tsx`.
4. Run dev server to regenerate route tree.
5. Run `pnpm run typecheck`.

## Success Criteria

- [ ] `/plans` renders full-screen without sidebar
- [ ] Content fills entire viewport width
- [ ] Back button navigates to `/questions`
- [ ] "Upgrade to Pro" sidebar button correctly navigates to `/plans`
- [ ] Route tree regenerates cleanly
- [ ] `pnpm run typecheck` passes
