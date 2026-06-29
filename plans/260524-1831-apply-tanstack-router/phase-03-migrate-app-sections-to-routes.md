---
phase: 3
title: "Migrate app sections to routes"
status: completed
priority: P2
effort: "3h"
dependencies: [2]
---

# Phase 3: Migrate app sections to routes

## Context Links

- `apps/web/src/app/App.tsx`
- `apps/web/src/app/components/app-sidebar-menu.tsx`
- `apps/web/src/app/components/question-selection.tsx`
- `apps/web/src/app/components/EssaySubmission.tsx`
- `apps/web/src/app/components/GradingResults.tsx`
- `apps/web/src/app/components/ErrorTracking.tsx`
- `apps/web/src/app/components/DrillExercises.tsx`
- `apps/web/src/app/components/SubscriptionPlans.tsx`

## Overview

Move user-visible sections from Radix tab rendering to TanStack Router routes while preserving the current sidebar layout and essay workflow.

## Key Insights

- Keep flow state in a top-level shell first. Do not introduce persistence.
- `selectedQuestion` and `gradingResult` are transient app state; URLs can identify section, not full workflow data yet.
- Results route should handle missing `gradingResult` with the same empty-state UI or redirect policy.

## Requirements

- Functional:
  - `/questions` renders `QuestionSelection`.
  - `/submit` renders `EssaySubmission`.
  - `/results` renders `GradingResults` only when `gradingResult` exists.
  - `/tracking`, `/drills`, `/plans` render current feature views.
  - Selecting a question navigates to `/submit`.
  - Submitting an essay navigates to `/results`.
  - New essay navigates to `/questions`.
  - View drills navigates to `/drills`.
- Non-functional:
  - Preserve sidebar shell, responsive trigger, footer, and visual layout.
  - Avoid adding backend/API calls.
  - Keep component props narrow and typed.

## Architecture

Proposed shape:

```text
src/app/app-shell.tsx            owns selectedQuestion + gradingResult
src/routes/__root.tsx            renders <AppShell />
src/routes/questions.tsx         renders question route component
src/routes/submit.tsx            renders submit route component
src/routes/results.tsx           renders results route component
src/routes/tracking.tsx          renders tracking route component
src/routes/drills.tsx            renders drills route component
src/routes/plans.tsx             renders plans route component
```

Use React context only if route components need callbacks/state from the shell and prop passing through `Outlet` becomes awkward. Keep it local to `apps/web/src/app`.

## Related Code Files

- Modify: `apps/web/src/app/App.tsx` or move content to `apps/web/src/app/app-shell.tsx`
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Create: `apps/web/src/routes/questions.tsx`
- Create: `apps/web/src/routes/submit.tsx`
- Create: `apps/web/src/routes/results.tsx`
- Create: `apps/web/src/routes/tracking.tsx`
- Create: `apps/web/src/routes/drills.tsx`
- Create: `apps/web/src/routes/plans.tsx`
- Optional create: `apps/web/src/app/app-flow-context.tsx`

## Implementation Steps

1. Extract shell from `App.tsx` if needed:
   - keep sidebar provider, header, content wrapper, footer
   - replace `Tabs`/`TabsContent` with `Outlet`
2. Derive active section from router location:
   - map pathname to `AppSection`
   - keep Results disabled/gated when no `gradingResult`
3. Provide flow state and actions to route components:
   - `handleQuestionSelect`
   - `handleEssaySubmit`
   - `handleNewEssay`
   - `handleViewDrills`
4. Create route files using `createFileRoute`.
5. Replace `setActiveTab(...)` with router navigation:
   - question selected -> navigate `/submit`
   - essay submitted -> navigate `/results`
   - new essay -> navigate `/questions`
   - drills CTA -> navigate `/drills`
6. Preserve fallback empty states:
   - `/submit` without selected question still allows choose/change flow or sends user to `/questions`
   - `/results` without grading result shows current empty state or redirects to `/questions`

## Todo List

- [x] Extract or adapt app shell.
- [x] Add section routes.
- [x] Replace tab state transitions with navigation calls.
- [x] Keep Results gated.
- [x] Preserve existing feature component props.

## Success Criteria

- [x] Browser URLs reflect active section.
- [x] Existing essay flow still works end to end.
- [x] Sidebar active state follows URL.
- [x] Direct navigation to each route renders the expected section.
- [x] No backend, auth, upload, persistence, or payment scope added.

## Risk Assessment

- Risk: transient essay state lost on reload.
- Mitigation: acceptable for this pass; document as unchanged prototype limit.
- Risk: route components require too much shared state.
- Mitigation: keep one small app-flow context instead of drilling through route files.
- Risk: large component files tempt broad refactor.
- Mitigation: migrate routing only; note future modularization separately.

## Security Considerations

- Routes expose no sensitive data.
- Mock grading remains client-side demo logic.

## Next Steps

- Update sidebar links and default redirects.
