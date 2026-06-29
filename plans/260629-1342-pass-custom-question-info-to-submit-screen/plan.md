---
title: "Pass custom question info to submit screen with read-only metadata"
description: "Show task/type from CustomQuestionSetup as read-only labels in EssaySubmission toolbar; back button returns to /questions?tab=custom"
status: completed
priority: P2
branch: "develop"
tags: ["custom-question", "ux"]
blockedBy: []
blocks: []
created: "2026-06-29T06:46:54.217Z"
createdBy: "ck-cli"
source: cli
---

# Pass custom question info to submit screen with read-only metadata

## Overview

When a user fills in the custom question setup (task, essayType, prompt, optional image) and clicks
"Start", they land on `/submit/custom`. Currently `EssaySubmission` hides the task/type selects
when a pre-selected question is passed — so the user sees nothing about what they entered. The fix:
show task + essayType as non-editable labels in the toolbar. If the user wants to change them, they
click Back, which must go to `/questions?tab=custom` (not `/questions`).

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Show read-only task/type labels in submit toolbar](./phase-01-display-read-only-task-type-in-submit-screen.md) | Complete |
| 2 | [Fix back navigation for custom question flow](./phase-02-fix-back-navigation-for-custom-question-flow.md) | Complete |

## Key Files

- `apps/web/src/app/components/EssaySubmission.tsx` — toolbar logic
- `apps/web/src/routes/_fullscreen.tsx` — back button
- `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` — `CustomSubmitView`

## Dependencies

None.

## Validation Log

### Session 1 — 2026-06-29

**Q1: Label placement** → In toolbar row (chips inline with existing toolbar row)
**Q2: Back navigation strategy** → `useRouterState` pathname check in `_fullscreen.tsx`
**Q3: Edge case — /submit/custom with no question in store** → Redirect to `/questions?tab=custom` immediately

### Verification Results
- Claims checked: 6
- Verified: 6 | Failed: 0 | Unverified: 0
- Tier: Light (2 phases)

### Whole-Plan Consistency Sweep
- Phase 1 and Phase 2 consistent with validation decisions
- No stale terms or contradictions found
- Recommendation: proceed to implementation

### Implementation Session — 2026-06-29

- Completed Phase 1 and Phase 2.
- Verification: `pnpm --filter @writebuddy/web typecheck` passed; `pnpm run typecheck` passed; `pnpm run check` passed.
- Review: tester `DONE_WITH_CONCERNS` for missing browser harness only; UI review `DONE`; final code review `DONE` with score 98/100 and no blockers.
