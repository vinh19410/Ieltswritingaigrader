---
phase: 4
title: "Update navigation and redirects"
status: completed
priority: P2
effort: "1h"
dependencies: [3]
---

# Phase 4: Update navigation and redirects

## Context Links

- `apps/web/src/app/components/app-sidebar-menu.tsx`
- `apps/web/src/routes/__root.tsx`
- TanStack navigation docs: https://tanstack.com/router/latest/docs/guide/navigation

## Overview

Convert sidebar actions to TanStack Router links/navigation and define default behavior for `/`, unavailable results, and unknown routes.

## Key Insights

- Current sidebar already centralizes visible app sections.
- Results disabled behavior must remain user-facing, not just route-hidden.
- URL-based navigation should improve shareability without claiming state persistence.

## Requirements

- Functional:
  - Sidebar items navigate via `Link` or `router.navigate`.
  - Active sidebar item follows the current route.
  - `/` lands on `/questions`.
  - Unknown paths show a simple not-found route or redirect to `/questions`.
  - Results link remains disabled until a grading result exists.
- Non-functional:
  - Preserve accessibility of sidebar buttons/links.
  - Avoid in-app explanatory text about routing.

## Architecture

Navigation source of truth:

```text
AppSection -> path map -> sidebar link target
router state -> active AppSection
```

## Related Code Files

- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Modify: `apps/web/src/routes/__root.tsx`
- Create or modify: `apps/web/src/routes/index.tsx`
- Optional create: `apps/web/src/routes/-not-found.tsx`

## Implementation Steps

1. Add a typed map:
   - `questions -> /questions`
   - `submit -> /submit`
   - `results -> /results`
   - `tracking -> /tracking`
   - `drills -> /drills`
   - `plans -> /plans`
2. Update `AppSidebarMenu` API:
   - prefer `activeSection` instead of `activeTab`
   - replace generic `onNavigate(section)` with route-aware link handling
   - keep disabled Results guard
3. Add `/` route redirect/alias to `/questions`.
4. Add not-found handling at root route.
5. Confirm mobile sidebar trigger still works.

## Todo List

- [x] Add route path mapping.
- [x] Convert sidebar navigation.
- [x] Add `/` redirect or alias.
- [x] Add not-found behavior.
- [x] Confirm disabled Results UX.

## Success Criteria

- [x] Sidebar clicks change URL and content.
- [x] Browser back/forward moves between sections.
- [x] `/` reaches questions route.
- [x] Unknown route handled cleanly.
- [x] Results cannot be opened from sidebar before grading result exists.

## Risk Assessment

- Risk: disabled link becomes focusable/clickable in unexpected ways.
- Mitigation: use button semantics or `disabled` state for gated Results item.
- Risk: route aliases create active-state mismatch.
- Mitigation: normalize active section from pathname map.

## Security Considerations

- Client-side routes are not authorization boundaries.
- Do not present disabled Results as access control.

## Next Steps

- Run build/typecheck and update docs.
