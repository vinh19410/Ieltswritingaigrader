---
phase: 2
title: "Update navigation links"
status: completed
priority: P1
effort: "10m"
dependencies: [1]
---

# Phase 2: Update navigation links

## Overview

Update all navigation calls that point to the old `/_app/submit/$questionId` route to use the new `/_fullscreen/submit/$questionId` path.

## Related Code Files

- Modify: `apps/web/src/routes/_app/questions.tsx` (line 16)

## Implementation Steps

1. In `questions.tsx`, update navigate call:
   ```tsx
   // Before
   void navigate({ to: "/submit/$questionId", params: { questionId: question.id } });
   // After — TanStack Router resolves based on route tree, path stays same since $questionId param pattern is unique
   ```
   
   **Note:** TanStack Router file-based routing uses the route tree. The `to:` path is type-safe — after regenerating route tree, the correct path will be enforced by TypeScript.

2. Regenerate route tree:
   ```
   cd apps/web && pnpm tsc --noEmit
   ```
   This will surface any broken route references. If TanStack Router auto-generates `routeTree.gen.ts`, run the dev server or build to trigger regeneration.

3. Verify the `returnUrl` in submit route's auth redirect still works:
   ```tsx
   void navigate({ to: "/sign-in", search: { returnUrl: `/submit/${questionId}` } });
   ```
   This is a raw URL string for post-login redirect — should still resolve correctly since the browser URL path won't include `_fullscreen` prefix (layout routes are pathless in URL).

## Success Criteria

- [ ] Questions page navigates to fullscreen submit route
- [ ] Route tree regenerated without errors
- [ ] Auth redirect returnUrl still functional
