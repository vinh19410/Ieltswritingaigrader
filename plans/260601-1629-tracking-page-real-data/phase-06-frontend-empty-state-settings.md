---
phase: 6
title: "Frontend Empty State + Settings"
status: pending
priority: P2
effort: "1.5h"
dependencies: [2, 5]
---

# Phase 6: Frontend Empty State + Settings

## Overview

Handle zero-submission users with an empty state CTA, and add target band setting to a settings page.

## Related Code Files

- Modify: `apps/web/src/app/components/ErrorTracking.tsx` (add empty state conditional)
- Create: `apps/web/src/app/components/tracking-empty-state.tsx`
- Create: `apps/web/src/routes/_app/settings.tsx` (new route)
- Create: `apps/web/src/app/components/user-settings-form.tsx`
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx` (add Settings nav item)

## Implementation Steps

1. Create `tracking-empty-state.tsx`:
   - Friendly message: "Start practicing to see your progress"
   - CTA button linking to `/` or question selection page
   - Use existing Card + Button components
   - Include an icon (use lucide-react)

2. Add conditional in `ErrorTracking.tsx`:
   ```tsx
   if (data.totalSubmissions === 0) {
     return <TrackingEmptyState />
   }
   ```

3. Create settings route `apps/web/src/routes/_app/settings.tsx`:
   - Simple page with "Settings" header
   - Contains `UserSettingsForm` component

4. Create `user-settings-form.tsx`:
   - Fetch current settings via `useSuspenseQuery(userSettingsQueryOptions)`
   - Dropdown/select for target band (4.0, 4.5, 5.0 ... 9.0)
   - On change: call `updateUserSettings` mutation
   - Use `useMutation` with `onSuccess` → invalidate `['tracking', 'progress']` and `['user-settings']` queries
   - Show success toast on save

5. Add "Settings" to sidebar navigation in `app-sidebar-menu.tsx`:
   - Icon: Settings (lucide-react)
   - Route: `/settings`

6. Run TanStack Router codegen to update `routeTree.gen.ts`

## Success Criteria

- [ ] New user (0 submissions) sees empty state with CTA
- [ ] CTA navigates to practice/question page
- [ ] Settings page accessible from sidebar
- [ ] Target band selector works (saves to API, reflected on tracking page)
- [ ] Changing target band updates the "Target Band" card on tracking page
