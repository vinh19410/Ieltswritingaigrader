---
phase: 1
title: Create Standalone Auth Layout
status: completed
priority: P1
effort: 1h
dependencies: []
---

# Phase 1: Create Standalone Auth Layout

## Overview

Create a route layout that renders auth pages (sign-in, sign-up, sso-callback) as standalone full-page views without the AppShell sidebar. Currently all routes render inside `App` → `AppShell` (sidebar + content). Auth pages need a separate layout path.

## Requirements

- Auth routes (`/sign-in`, `/sign-up`, `/sso-callback`) render full-page with gradient background
- No sidebar, no header, no footer from AppShell
- Authenticated users visiting auth pages get redirected to `/questions`
- Unauthenticated users see the auth form

## Architecture

TanStack Router supports layout routes via `_layout` convention. Create an `_auth` layout route that wraps auth pages without the AppShell.

Current structure:
```
__root.tsx → App (AppShell with sidebar) → Outlet (all pages)
```

Target structure:
```
__root.tsx → conditional layout
  ├── _auth.tsx → AuthLayout (standalone, no sidebar) → sign-in, sign-up, sso-callback
  └── _app.tsx → AppShell (sidebar) → questions, submit, results, etc.
```

## Related Code Files

- Modify: `apps/web/src/routes/__root.tsx` — change to render Outlet directly (no App wrapper)
- Create: `apps/web/src/routes/_auth.tsx` — auth layout route (gradient bg, centered card)
- Create: `apps/web/src/routes/_app.tsx` — app layout route (wraps AppShell)
- Modify: `apps/web/src/routes/sign-in.tsx` → move to `apps/web/src/routes/_auth/sign-in.tsx`
- Modify: `apps/web/src/routes/sign-up.tsx` → move to `apps/web/src/routes/_auth/sign-up.tsx`
- Move: `apps/web/src/routes/index.tsx` → `apps/web/src/routes/_app/index.tsx`
- Move: `apps/web/src/routes/questions.tsx` → `apps/web/src/routes/_app/questions.tsx`
- Move: `apps/web/src/routes/submit.tsx` → `apps/web/src/routes/_app/submit.tsx`
- Move: `apps/web/src/routes/results.tsx` → `apps/web/src/routes/_app/results.tsx`
- Move: `apps/web/src/routes/tracking.tsx` → `apps/web/src/routes/_app/tracking.tsx`
- Move: `apps/web/src/routes/drills.tsx` → `apps/web/src/routes/_app/drills.tsx`
- Move: `apps/web/src/routes/plans.tsx` → `apps/web/src/routes/_app/plans.tsx`

## Implementation Steps

1. Create `apps/web/src/routes/_auth.tsx` layout:
   - Import `Outlet` from TanStack Router
   - Import `useAuth` from `@clerk/clerk-react` for redirect check
   - If user is signed in, redirect to `/questions`
   - Render: full-page gradient background + centered `<Outlet />`

2. Create `apps/web/src/routes/_app.tsx` layout:
   - Move `App` component logic here (AuthTokenProvider + AppShell)
   - Render `<Outlet />` inside AppShell

3. Update `apps/web/src/routes/__root.tsx`:
   - Remove `App` import, just render `<Outlet />`
   - Keep `notFoundComponent`

4. Move existing route files into `_app/` directory:
   - `index.tsx`, `questions.tsx`, `submit.tsx`, `results.tsx`, `tracking.tsx`, `drills.tsx`, `plans.tsx`
   - Update `createFileRoute` paths to include `/_app/` prefix

5. Move auth routes into `_auth/` directory:
   - `sign-in.tsx`, `sign-up.tsx`
   - Update `createFileRoute` paths to include `/_auth/` prefix

6. Run `pnpm --filter @ielts-writing-ai-grader/web typecheck` to verify route tree regeneration

## Success Criteria

- [ ] Auth pages render full-page without sidebar
- [ ] App pages still render with sidebar layout
- [ ] Authenticated users on `/sign-in` or `/sign-up` redirect to `/questions`
- [ ] Route tree regenerates correctly (no typecheck errors)
- [ ] Existing navigation between app pages still works
