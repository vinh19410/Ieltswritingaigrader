---
phase: 5
title: "Navigation & Polish"
status: pending
priority: P2
effort: "1h"
dependencies: [3, 4]
---

# Phase 5: Navigation & Polish

## Overview

Add "My History" to sidebar navigation, contextual links from question pages, and final UX polish.

## Requirements

- Functional: sidebar nav item for global history, contextual "View history" on question-related pages
- Non-functional: consistent with existing sidebar design, active state highlighting

## Related Code Files

- Modify: `apps/web/src/app/app-section-routes.ts` (add "submissions" section)
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx` (add nav item)
- Modify: `apps/web/src/app/app-shell.tsx` (map submissions route to sidebar active state)

## Implementation Steps

1. **Update app-section-routes.ts**:
   - Add `"submissions"` to `AppSection` type
   - Add `submissions: "/submissions"` to `APP_SECTION_ROUTES`

2. **Update app-sidebar-menu.tsx**:
   - Add navigation item: `{ value: "submissions", label: "My History", description: "Past essays", icon: History }`
   - Import `History` from lucide-react
   - Place after "Questions" in the nav items array

3. **Update app-shell.tsx**:
   - Map `submissions` section to sidebar active state in `getAppSectionFromPathname` logic

4. **Polish**:
   - Ensure `/submissions/$submissionId` highlights "My History" in sidebar
   - Verify mobile responsive behavior
   - Test navigation flow: questions → submit → results → history → detail → back

5. Run `pnpm run typecheck`

## Success Criteria

- [ ] "My History" appears in sidebar with History icon
- [ ] Clicking navigates to `/submissions`
- [ ] Active state highlights correctly on history pages
- [ ] Mobile sidebar works correctly
- [ ] Full navigation flow works end-to-end
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Low risk: UI-only changes to existing navigation pattern
