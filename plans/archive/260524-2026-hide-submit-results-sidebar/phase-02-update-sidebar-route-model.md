---
phase: 2
title: "Update sidebar route model"
status: completed
priority: P2
effort: "1.5h"
dependencies: [1]
---

# Phase 2: Update sidebar route model

## Context Links

- [Plan](./plan.md)
- [Phase 1](./phase-01-audit-current-flow-navigation.md)
- `apps/web/src/app/components/app-sidebar-menu.tsx`
- `apps/web/src/app/app-section-routes.ts`
- `apps/web/src/app/app-shell.tsx`

## Overview

Remove `Submit` and `Results` from visible sidebar navigation while keeping their route definitions and redirect flow intact.

## Key Insights

- The smallest change is in `navigationItems`.
- `AppSection` should keep `submit` and `results` because routes and `activeSection` still need to recognize those URLs.
- `/submit` and `/results` should highlight `Questions` as the parent writing flow.
- The disabled state for hidden `submit` and `results` should be removed from sidebar item rendering if no visible item uses it.

## Requirements

- Functional:
  - Sidebar renders only `Questions`, `Progress`, `Drills`, and `Plans`.
  - `/submit` remains reachable after choosing a question.
  - `/results` remains reachable after submitting an essay.
  - Sidebar mobile close behavior still works after visible item clicks.
- Non-functional:
  - Keep route names and URLs stable.
  - Keep component props typed.
  - Avoid new dependencies and broad refactors.

## Architecture

Keep two concepts separate:

```text
APP_SECTION_ROUTES: all URL-backed sections, including internal flow routes
sidebarNavigationItems: only user-selectable top-level sections
visibleActiveSection: questions for submit/results, otherwise current section
```

Potential implementation:

```ts
const sidebarNavigationItems = navigationItems.filter(
  (item) => item.value !== "submit" && item.value !== "results",
);
```

Or define the visible array directly to make intent explicit.

## Related Code Files

- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Modify: `apps/web/src/app/app-shell.tsx`
- Optional modify: `apps/web/src/app/app-section-routes.ts`
- Optional modify: `apps/web/src/routes/submit.tsx`
- Optional modify: `apps/web/src/routes/results.tsx`

## Implementation Steps

1. Update `app-sidebar-menu.tsx` so the rendered navigation array excludes `submit` and `results`.
2. Remove unused imports/icons caused by hiding those items, likely `BarChart3` and `FileText`.
3. Simplify disabled logic to only handle visible routes if no visible route needs selected-question/result gating.
4. In `app-shell.tsx`, pass `questions` as the sidebar active section when current route is `submit` or `results`.
5. Keep `AppSection`, `APP_SECTION_ROUTES`, `handleQuestionSelect`, and `handleEssaySubmit` intact.
6. If `/submit` needs better direct-access UX, add a concise empty state with a button to `/questions`.
7. If `/results` empty state stays, ensure text still uses "Submit an essay..." without relying on sidebar item.

## Todo List

- [x] Remove Submit from visible sidebar.
- [x] Remove Results from visible sidebar.
- [x] Keep internal routes unchanged.
- [x] Highlight Questions while on internal submit/results routes.
- [x] Clean unused imports and dead disabled checks.
- [x] Preserve mobile sidebar close behavior.

## Success Criteria

- [x] `Submit` is not rendered in sidebar.
- [x] `Results` is not rendered in sidebar.
- [x] Question selection still navigates to `/submit`.
- [x] Essay submission still navigates to `/results`.
- [x] No TypeScript unused import or type errors.

## Risk Assessment

- Risk: `activeSection` can be `submit` or `results` while no visible item matches. Mitigation: map those internal routes to the visible `Questions` parent item.
- Risk: route tree generation changes generated files. Mitigation: do not hand-edit `routeTree.gen.ts`; let build/typecheck regenerate if needed.

## Security Considerations

- No security-sensitive behavior changes.

## Next Steps

- Phase 3 verifies compile and route behavior.
