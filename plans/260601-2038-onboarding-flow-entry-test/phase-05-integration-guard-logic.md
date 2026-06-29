---
phase: 5
title: "Integration & Guard Logic"
status: pending
priority: P1
effort: "2h"
dependencies: [2, 4]
---

# Phase 5: Integration & Guard Logic

## Overview

Wire the onboarding flow into the app's navigation. After sign-up, redirect to `/onboarding`. Show onboarding only once (check `onboardingCompleted` flag). Update settings page to allow editing currentBand later.

## Requirements

- Functional: Auto-redirect new users to onboarding, never show again after completed/skipped
- Non-functional: No flash of main app before redirect, minimal latency

## Architecture

The `_app.tsx` layout (or a child component) checks onboarding status on mount. If `completed === false`, redirect to `/onboarding`. The onboarding route itself does NOT redirect away (to avoid loops).

Strategy: Use TanStack Router's `beforeLoad` or a wrapper component in the app layout that checks onboarding status from a prefetched query.

## Related Code Files

- Modify: `apps/web/src/routes/_app.tsx` (mount guard component)
- Create: `apps/web/src/app/components/onboarding-guard.tsx`
- Modify: `apps/web/src/app/components/user-settings-form.tsx` (add currentBand field)
- Modify: `apps/web/src/app/app-shell.tsx` (hide band UI when null)
- Modify: `apps/web/src/app/components/ErrorTracking.tsx` (hide target progress when null)

## Implementation Steps

1. Create `onboarding-guard.tsx`:
   - Uses `useQuery(onboardingStatusQueryOptions())` to check status
   - If `completed === false` AND current route is NOT `/onboarding` → `navigate({ to: '/onboarding' })`
   - If `completed === true` AND current route IS `/onboarding` → `navigate({ to: '/questions' })`
   - Shows nothing (or a spinner) while loading status

2. Integrate guard into `_app.tsx`:
   - Mount `<OnboardingGuard />` inside `AppLayout` (after `AuthTokenProvider`)
   - Guard runs on every authenticated page load but only redirects once (query is cached)
   - This is the primary redirect mechanism (confirmed over _auth.tsx-only approach)

3. Update sign-up redirect:
   - `_auth.tsx` currently redirects signed-in users to `/questions` — leave as-is
   - The `_app.tsx` guard will catch them and redirect to `/onboarding` if not completed
   - No changes needed to `_auth.tsx`

4. Update `user-settings-form.tsx`:
   - Add "Current Band" selector alongside existing "Target Band"
   - Uses same BAND_OPTIONS
   - Mutation updates both fields

5. Hide band UI when bands are null:
   - Sidebar footer: hide "Current Band" display when `currentBand === null`
   - Tracking page: hide target progress section when `targetBand === null`
   - Show subtle "Set your band in Settings" link only in Settings page itself

6. Handle edge cases:
   - User manually navigates to `/onboarding` after completing → redirect to `/questions`
   - User clears cookies/re-signs-in → `onboardingCompleted` is in DB, so they won't see it again
   - Query caching: invalidate onboarding status after complete/skip mutations

<!-- Updated: Validation Session 1 - guard in _app.tsx confirmed, hide band UI when null -->

## Success Criteria

- [ ] New users see onboarding after sign-up (not /questions)
- [ ] Returning users (onboardingCompleted=true) never see onboarding
- [ ] Skipped users never see onboarding again
- [ ] No redirect loop between onboarding and app routes
- [ ] Settings page shows currentBand editor
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Race condition: onboarding status query might not resolve before first render → guard shows spinner during loading
- Clerk redirect timing: sign-up callback might fire before DB document exists → onboarding service defaults to `completed: false` for missing docs (correct behavior)
