---
phase: 4
title: "Inline Recent Attempts"
status: pending
priority: P2
effort: "2h"
dependencies: [2, 3]
---

# Phase 4: Inline Recent Attempts

## Overview

Add a compact "Recent Attempts" section to the submit page showing the user's last 3 submissions for the current question, with a "View all" link to the per-question history.

## Requirements

- Functional: show last 3 attempts for current questionId on submit page, link to full per-question history
- Non-functional: non-blocking (don't delay essay form render), graceful empty state

## Architecture

- New `RecentAttemptsInline` component fetches via `questionSubmissionsQueryOptions(questionId, 1, 3)`
- Embedded in existing `submit.$questionId.tsx` route below the essay form
- Per-question full history accessible at `/submissions?questionId=X` (reuse global list with filter)

## Related Code Files

- Create: `apps/web/src/app/components/recent-attempts-inline.tsx`
- Modify: `apps/web/src/routes/_app/submit.$questionId.tsx` (add RecentAttemptsInline below form)
- Modify: `apps/web/src/app/api-client.ts` (ensure `fetchQuestionSubmissions` supports limit=3)
- Modify: `apps/web/src/routes/_app/submissions.tsx` (support `questionId` search param filter)

## Implementation Steps

1. **RecentAttemptsInline component**:
   - Props: `questionId: string`
   - Uses `useQuery` (not suspense — non-blocking) with `questionSubmissionsQueryOptions(questionId, 1, 3)`
   - Renders compact cards: date + overall band + task type
   - "View all history" link → `/submissions?questionId={questionId}`
   - Empty state: hidden or "No previous attempts" text
   - Loading: subtle skeleton

2. **Integrate in submit route** — add `<RecentAttemptsInline questionId={questionId} />` below the `EssaySubmission` component in `submit.$questionId.tsx`

3. **Update submissions list route** — support optional `questionId` search param in `/submissions`:
   - If `questionId` present, use `questionSubmissionsQueryOptions` instead of global
   - Show breadcrumb/header indicating filtered view

4. Run `pnpm run typecheck`

## Success Criteria

- [ ] Submit page shows last 3 attempts for current question
- [ ] "View all" link navigates to filtered submissions list
- [ ] Component doesn't block essay form rendering
- [ ] Empty state handled gracefully (no attempts yet)
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Low risk: additive UI, non-blocking query
- Edge case: custom questions (no questionId) — hide the section when questionId is absent
