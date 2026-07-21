---
phase: 1
title: "Update sidebar with upgrade CTA and user stats"
status: done
priority: P2
effort: "45m"
dependencies: []
---

# Phase 1: Update sidebar with upgrade CTA and user stats

## Overview

Redesign sidebar footer per Figma: add gradient "Upgrade to Pro" button that navigates to `/plans`, show user stats (current band, essays remaining), and remove "Plans" from the navigation items list.

## Requirements

- Functional: "Upgrade to Pro" button navigates to `/plans`. User stats display band score and essays remaining (static/placeholder for now since no subscription system exists yet).
- Non-functional: Match Figma gradient style (`from-blue-600 to-purple-600`). Button visible in both expanded and collapsed sidebar states.

## Architecture

Sidebar footer structure (from Figma reference):
```
SidebarFooter
├── Upgrade to Pro button (gradient, Crown + Sparkles icons)
├── User info (Avatar + name + plan badge) — Clerk UserButton handles this
└── Stats section (band score, essays remaining)
```

Since Clerk's `UserButton` already handles avatar/name, keep it but add the upgrade button above and stats below.

## Related Code Files

- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx` (remove Plans nav item, add upgrade button + stats in footer)
- Modify: `apps/web/src/app/app-section-routes.ts` (remove `plans` from AppSection type and routes map)
- Modify: `apps/web/src/app/app-shell.tsx` (remove plans from section mapping if referenced)

## Implementation Steps

1. Remove `plans` entry from `navigationItems` array in `app-sidebar-menu.tsx`.
2. Remove `plans` from `AppSection` type and `APP_SECTION_ROUTES` in `app-section-routes.ts`.
3. Add "Upgrade to Pro" button in `SidebarFooter` above the `UserButton`:
   - Gradient: `bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700`
   - Icons: `Crown` (left) + `Sparkles` (right)
   - Text: "Upgrade to Pro"
   - onClick: `navigate({ to: "/plans" })`
   - In collapsed state: show only Crown icon (no text)
4. Add user stats section below UserButton:
   - "Current Band" with Badge showing "7.0" (placeholder)
   - "Essays Remaining" with Badge showing "5 / 5" (placeholder)
   - Wrap in `group-data-[collapsible=icon]:hidden` to hide when collapsed
5. Run `pnpm run typecheck`.

## Success Criteria

- [ ] "Plans" nav item removed from sidebar
- [ ] "Upgrade to Pro" gradient button visible in sidebar footer
- [ ] Button navigates to `/plans` on click
- [ ] Button shows only icon when sidebar is collapsed
- [ ] User stats (band, essays) displayed below UserButton
- [ ] Stats hidden when sidebar collapsed
- [ ] `pnpm run typecheck` passes
