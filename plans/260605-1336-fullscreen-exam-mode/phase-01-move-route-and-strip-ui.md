---
phase: 1
title: "Move route and strip UI"
status: completed
priority: P1
effort: "15m"
dependencies: []
---

# Phase 1: Move route and strip UI

## Overview

Move submit route file from `_app/` to `_fullscreen/` directory and strip non-essential UI elements.

## Related Code Files

- Move: `apps/web/src/routes/_app/submit.$questionId.tsx` → `apps/web/src/routes/_fullscreen/submit.$questionId.tsx`

## Implementation Steps

1. Move the file:
   ```
   mv apps/web/src/routes/_app/submit.$questionId.tsx apps/web/src/routes/_fullscreen/submit.$questionId.tsx
   ```

2. Update `createFileRoute` path from `"/_app/submit/$questionId"` to `"/_fullscreen/submit/$questionId"`

3. Fix relative import paths (moving one level — from `_app/` to `_fullscreen/`):
   - All `../../app/...` imports stay the same (both dirs are same depth under `routes/`)

4. Strip UI in `CustomSubmitView`:
   - Remove `QuotaUsageBanner` render (line with `quota.remaining === 1`)
   - Keep `QuotaBlockedView` (when remaining === 0, user can't submit — must show)
   - Remove wrapper `<div className="space-y-4">`, render `EssaySubmission` directly

5. Strip UI in `QuestionSubmitView`:
   - Remove `QuotaUsageBanner` render
   - Remove `<RecentAttemptsInline>` component
   - Remove wrapper `<div className="space-y-4">`, render `EssaySubmission` directly
   - Keep `QuotaBlockedView`

6. Remove unused imports: `QuotaUsageBanner`, `RecentAttemptsInline`

7. Run `pnpm tsc --noEmit` in apps/web to verify no type errors

## Success Criteria

- [ ] Route file exists at `_fullscreen/submit.$questionId.tsx`
- [ ] Old file removed from `_app/`
- [ ] Only EssaySubmission + QuotaBlockedView rendered (no banner, no recent attempts)
- [ ] TypeScript compiles without errors
