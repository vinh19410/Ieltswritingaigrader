---
phase: 1
title: "Audit current navigation and dependencies"
status: completed
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Audit current navigation and dependencies

## Context Links

- [Scout report](./reports/router-adoption-scout-report.md)
- `apps/web/package.json`
- `apps/web/src/main.tsx`
- `apps/web/src/app/App.tsx`
- `apps/web/src/app/components/app-sidebar-menu.tsx`
- `apps/web/vite.config.ts`

## Overview

Confirm the current navigation state, dependency state, and route candidates before adding TanStack Router.

## Key Insights

- Verified: TanStack Router not applied.
- Current navigation is state-only; URLs do not represent sections.
- `App.tsx` is 139 lines, but several feature files exceed 200 lines. Avoid broad modularization here; keep route migration scoped.

## Requirements

- Functional: identify all user-visible app sections and navigation state transitions.
- Non-functional: preserve current UI behavior while introducing URL routing later.

## Architecture

Current:

```text
main.tsx -> <App /> -> activeTab state -> <TabsContent />
```

Target:

```text
main.tsx -> <RouterProvider /> -> root route shell -> section routes
```

## Related Code Files

- Modify later: `apps/web/package.json`
- Modify later: `apps/web/vite.config.ts`
- Modify later: `apps/web/src/main.tsx`
- Modify later: `apps/web/src/app/App.tsx`
- Modify later: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Create later: `apps/web/src/router.tsx`
- Create later: `apps/web/src/routes/**`

## Implementation Steps

1. Re-run `rg -n "@tanstack|createRouter|RouterProvider|routeTree.gen|createFileRoute|createRootRoute" apps/web pnpm-lock.yaml`.
2. Confirm `apps/web/package.json` dependency state.
3. Confirm sidebar route labels and disabled Results behavior.
4. Decide final section-to-path mapping from current `AppSection` values.
5. Record any unexpected existing router usage before changing files.

## Todo List

- [x] Search dependencies and source for TanStack Router.
- [x] Confirm route candidates from `AppSection`.
- [x] Confirm current app state transitions.
- [x] Confirm no overlapping unfinished plan.

## Success Criteria

- [x] Findings match or update scout report.
- [x] Route mapping is explicit.
- [x] No implementation begins before dependency and route audit are complete.

## Risk Assessment

- Risk: hidden imports in generated files or lockfile noise.
- Mitigation: use `rg` over package files and `apps/web/src`.

## Security Considerations

- No secrets or user data touched.
- Do not inspect env files.

## Next Steps

- Proceed to dependency and Vite setup.
