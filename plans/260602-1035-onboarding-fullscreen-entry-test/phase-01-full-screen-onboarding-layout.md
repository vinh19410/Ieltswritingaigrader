---
phase: 1
title: "Full-screen onboarding layout"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Full-screen onboarding layout

## Overview

Move onboarding from inside `_app` layout (with sidebar/header) to a dedicated `_onboarding` layout route with minimal header (logo only) and full viewport content area.

## Requirements

- Functional: Onboarding renders full-screen without sidebar; minimal header shows only logo; content centered max-w-3xl
- Non-functional: No flash of sidebar before redirect; guard logic preserved

## Architecture

TanStack Router file-based routing allows parallel layout routes at the same level. Currently:
- `_app.tsx` → layout with `AppShell` (sidebar + header) + `OnboardingGuard`
- `_app/onboarding.tsx` → onboarding page inside AppShell

Target:
- `_onboarding.tsx` → new layout with minimal header only + `AuthTokenProvider`
- `_onboarding/index.tsx` → onboarding page (full-screen)
- `_app.tsx` → keep `OnboardingGuard` (redirects to `/onboarding` which now hits `_onboarding` layout)

## Related Code Files

- Create: `apps/web/src/routes/_onboarding.tsx` (new layout route)
- Create: `apps/web/src/routes/_onboarding/index.tsx` (onboarding page)
- Modify: `apps/web/src/app/components/onboarding-guard.tsx` (verify redirect path still works)
- Delete: `apps/web/src/routes/_app/onboarding.tsx` (old route)

## Implementation Steps

1. Create `apps/web/src/routes/_onboarding.tsx`:
   - Import `AuthTokenProvider` (auth context needed for API calls)
   - Render minimal header: `GraduationCap` icon + "IELTS Writing AI Grader" text (same as `_fullscreen` but without Back button)
   - Add reverse-redirect guard: query `onboardingStatusQueryOptions()`, if `data.completed` → navigate to `/questions`
   - Outlet for child routes
   - Full viewport: `min-h-screen`, subtle bg differentiation (`bg-muted/30`)

2. Create `apps/web/src/routes/_onboarding/index.tsx`:
   - Register as `createFileRoute("/_onboarding/")` 
   - Render `OnboardingWizard` centered: `flex min-h-[calc(100vh-64px)] items-center justify-center`
   - Container: `w-full max-w-3xl px-4`

3. Delete `apps/web/src/routes/_app/onboarding.tsx`

4. Verify `OnboardingGuard` redirect path:
   - Currently navigates `to: "/onboarding"` — TanStack Router resolves this to `_onboarding/index` since the path matches
   - No change needed if path stays `/onboarding`

5. Run `pnpm run typecheck` to verify route tree regeneration

## Success Criteria

- [ ] Onboarding page renders without sidebar or main app header
- [ ] Only logo visible in minimal header
- [ ] Content is vertically + horizontally centered
- [ ] Guard still redirects unonboarded users to `/onboarding`
- [ ] Guard still redirects completed users away from `/onboarding`
- [ ] Typecheck passes

## Risk Assessment

- Route tree auto-generation: TanStack Router generates `routeTree.gen.ts` from file structure. Moving routes may require dev server restart.
- Auth context: Must wrap with `AuthTokenProvider` in new layout since it's outside `_app`.
