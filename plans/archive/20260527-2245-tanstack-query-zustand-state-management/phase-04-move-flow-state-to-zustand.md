# Phase 04 - Move Flow State To Zustand

## Context links

- Parent plan: [plan.md](plan.md)
- Research: [Zustand report](research/researcher-02-zustand-state-boundaries-report.md)
- Scout: [Current state usage](scout/scout-01-current-state-report.md)
- Files: `apps/web/src/app/app-shell.tsx`, `apps/web/src/app/app-flow-context.tsx`, `apps/web/src/routes/*.tsx`

## Overview

- Date: 2026-05-27
- Priority: P2
- Implementation status: Done
- Review status: Done
- Description: Replace cross-route flow context with a focused Zustand store.

## Key Insights

- Context currently exists to pass selected question, grading result, and actions to routes.
- Zustand can remove prop/context plumbing for cross-route client state.
- Navigation should remain in route/app code, not inside the store.
- API loading/errors should remain in React Query, not Zustand.

## Requirements

- Create `app-flow-store.ts` with typed state/actions.
- Store only selected question and displayable latest grading result.
- Keep navigation out of store actions.
- Remove or retire `AppFlowProvider` after route consumers migrate.
- Keep component-local UI state local.

## Architecture

`useAppFlowStore(selector)` is imported by routes and shell components. Routes compose store actions with TanStack Router navigation.

## Related code files

- Create: `apps/web/src/app/app-flow-store.ts`
- Modify: `apps/web/src/app/app-shell.tsx`
- Modify: `apps/web/src/routes/questions.tsx`
- Modify: `apps/web/src/routes/submit.tsx`
- Modify: `apps/web/src/routes/results.tsx`
- Modify or delete: `apps/web/src/app/app-flow-context.tsx`
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx` only if props change.

## Implementation Steps

1. Define `AppFlowState` with selected question and grading result.
2. Add actions: `setSelectedQuestion`, `setGradingResult`, `clearGradingResult`, `resetFlow`.
3. Use selectors in routes to avoid broad rerenders.
4. Update question selection route to set question and navigate to `/submit`.
5. Update submit route to read selected question and write grading result on mutation success.
6. Update results route to read result and reset or navigate as needed.
7. Simplify `app-shell.tsx` so it mainly renders layout/sidebar.

## Todo list

- [x] Create Zustand store.
- [x] Replace context consumers in routes.
- [x] Remove manual flow state from shell.
- [x] Remove unused context file or leave compatibility only if still imported.

## Success Criteria

- Flow works across `/questions`, `/submit`, `/results`.
- Sidebar receives selected question and grading result from store or route props.
- No API loading/error state in Zustand.
- No localStorage persistence added.

## Risk Assessment

- Removing context may touch several route files. Keep store minimal to reduce blast radius.
- Results route needs empty-state handling if user reloads `/results`.

## Security Considerations

- Essay and grading result stay memory-only.
- Do not add `persist` middleware without explicit product decision.

## Next steps

- Completed; next phase verified behavior and updated project docs.
