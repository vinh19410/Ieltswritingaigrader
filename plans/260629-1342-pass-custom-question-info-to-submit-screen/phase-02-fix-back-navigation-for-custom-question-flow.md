---
phase: 2
title: "Fix back navigation for custom question flow"
status: completed
priority: P2
dependencies: [1]
---

# Phase 2: Fix back navigation for custom question flow

## Overview

The `_fullscreen.tsx` layout back button always navigates to `/questions`. When the user is on
`/submit/custom` they should return to `/questions?tab=custom` so their previous context (custom
tab) is restored. The fix reads the current pathname from TanStack Router state and picks the
correct destination.

## Related Code Files

- Modify: `apps/web/src/routes/_fullscreen.tsx`
- Modify: `apps/web/src/routes/_app/questions.tsx`
- Modify: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` (edge case redirect)

## Architecture

`FullscreenLayout` uses `useNavigate` today. TanStack Router also exposes `useRouterState` which
gives `state.location.pathname` without needing child route params. No new abstractions needed.

```
/submit/custom  →  back → /questions?tab=custom
/submit/<id>    →  back → /questions          (unchanged)
/submit/<id>?fullTestTask2Retry=true  →  back → /questions (unchanged)
```

## Implementation Steps

1. In `_fullscreen.tsx`, import `useRouterState` from `@tanstack/react-router`:
   ```tsx
   import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
   ```

2. Inside `FullscreenLayout`, read the current pathname:
   ```tsx
   const pathname = useRouterState({ select: (s) => s.location.pathname });
   ```

3. Replace the hardcoded `navigate({ to: "/questions" })` with:
   ```tsx
   onClick={() => {
     if (pathname === "/submit/custom") {
       void navigate({ to: "/questions", search: { tab: "custom" } });
     } else {
       void navigate({ to: "/questions" });
     }
   }}
   ```

4. Update `validateSearch` in `apps/web/src/routes/_app/questions.tsx` to accept `tab: "custom"`:
   ```tsx
   validateSearch: (search: Record<string, unknown>): { tab?: QuestionSelectionTab } => ({
     tab: search.tab === "full-test" ? "full-test"
        : search.tab === "custom" ? "custom"
        : undefined,
   }),
   ```

5. Handle edge case — user opens `/submit/custom` directly with no question in store.
   In `CustomSubmitView` (`submit.$questionId.tsx`), add an early redirect when
   `storedQuestion` is null or not a custom question:
   ```tsx
   function CustomSubmitView() {
     const navigate = useNavigate();
     const storedQuestion = useAppFlowStore((state) => state.selectedQuestion);
     const customQuestion = storedQuestion?.id === 'custom' ? storedQuestion : null;

     useEffect(() => {
       if (!customQuestion) {
         void navigate({ to: "/questions", search: { tab: "custom" } });
       }
     }, [customQuestion, navigate]);

     if (!customQuestion) return <SubmitPending />;
     // ... rest of view
   }
   ```

<!-- Updated: Validation Session 1 - added edge case redirect (no question in store → /questions?tab=custom) -->

## Success Criteria

- [x] From `/submit/custom`, clicking Back lands on `/questions?tab=custom` with custom tab active
- [x] From `/submit/<id>` (regular question), clicking Back lands on `/questions` (task1 tab)
- [x] Opening `/submit/custom` with no question in store redirects to `/questions?tab=custom`
- [x] `pnpm run typecheck` passes
