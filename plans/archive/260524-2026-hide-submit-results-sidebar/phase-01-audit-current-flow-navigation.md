---
phase: 1
title: "Audit current flow navigation"
status: completed
priority: P2
effort: "45m"
dependencies: []
---

# Phase 1: Audit current flow navigation

## Context Links

- [Plan](./plan.md)
- [Scout report](./reports/navigation-flow-scout-report.md)
- `apps/web/src/app/app-section-routes.ts`
- `apps/web/src/app/app-shell.tsx`
- `apps/web/src/app/components/app-sidebar-menu.tsx`
- `apps/web/src/routes/submit.tsx`
- `apps/web/src/routes/results.tsx`

## Overview

Confirm current sidebar items, route mapping, and essay flow redirects before changing navigation.

## Key Insights

- Original `navigationItems` included `submit` and `results`.
- `handleQuestionSelect` already redirects to `/submit`.
- `handleEssaySubmit` already redirects to `/results`.
- Results route already handles missing grading result with an empty state.

## Requirements

- Functional: identify all places that assume Submit/Results are visible sidebar sections.
- Non-functional: do not change grading behavior, prompt selection, mock data, API usage, or route paths.

## Architecture

Current flow:

```text
QuestionSelection -> handleQuestionSelect -> /submit
EssaySubmission -> handleEssaySubmit -> /results
```

Sidebar should become:

```text
visible sections: questions, tracking, drills, plans
internal flow routes: submit, results
active sidebar parent for internal routes: questions
```

## Related Code Files

- Read: `apps/web/src/app/app-section-routes.ts`
- Read: `apps/web/src/app/app-shell.tsx`
- Read: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Read: `apps/web/src/routes/submit.tsx`
- Read: `apps/web/src/routes/results.tsx`

## Implementation Steps

1. Re-run `rg -n "submit|results|navigationItems|AppSection|APP_SECTION_ROUTES" apps/web/src/app apps/web/src/routes`.
2. Confirm `AppSection` includes `submit` and `results` for route state.
3. Confirm sidebar visible items are only sourced from `navigationItems`.
4. Confirm selected question and grading result redirects are already centralized in `app-shell.tsx`.
5. Confirm `/submit` and `/results` map visually to `Questions` as the parent writing flow.

## Todo List

- [x] Search navigation and route references.
- [x] Confirm route guards.
- [x] Confirm redirects after question selection and essay submit.
- [x] Confirm internal flow routes highlight `Questions`.

## Success Criteria

- [x] Full affected file list is known before edits.
- [x] No backend, persistence, or mock grading changes are needed.
- [x] `/submit` and `/results` highlight `Questions` as parent flow.

## Risk Assessment

- Risk: removing items from sidebar but leaving disabled checks creates dead code. Mitigation: simplify sidebar disabled logic after removal.
- Risk: direct deep-link to `/submit` without selected question feels stranded. Mitigation: preserve or improve existing empty-state path back to question selection if needed.

## Security Considerations

- No auth, storage, API, or sensitive data changes.

## Next Steps

- Phase 2 edits sidebar navigation and any route guard copy needed.
