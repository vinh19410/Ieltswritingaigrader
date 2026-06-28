---
title: "Full Test Mode - Dual Essay with 60-min Countdown"
description: "Full IELTS writing simulation: Task 1 + Task 2 in one timed session with manual or random question selection"
status: pending
priority: P2
branch: "develop"
tags: ["full-test", "timer", "exam-mode"]
blockedBy: []
blocks: []
created: "2026-06-28T08:17:44.910Z"
createdBy: "ck:plan"
source: skill
---

# Full Test Mode - Dual Essay with 60-min Countdown

## Overview

Add a full test mode where users complete both IELTS Task 1 and Task 2 in a single 60-minute timed session. Entry is a new "Full Test" tab on the `/questions` page. Users choose manual question selection or system-random. Both essays are graded sequentially via the existing `/grading` endpoint. Results show a dual-task summary.

## User Flow

```
/questions  →  "Full Test" tab
  → FullTestSetup modal
      ├── "Tự chọn đề" → pick Task1 question → pick Task2 question → start
      └── "Random"     → auto-assign T1 & T2 → start
  → /full-test  (new fullscreen route)
      ├── Step 1: Task 1 essay editor (60-min shared countdown visible)
      ├── "Next: Task 2" button → Step 2: Task 2 editor (timer continues)
      ├── "Submit" or time-up → grade T1 then T2 (2 API calls, sequential)
      └── /full-test/results  (dual grading result view)
```

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [State & Routing](./phase-01-state-routing.md) | Pending |
| 2 | [Question Selection UI](./phase-02-question-selection-ui.md) | Pending |
| 3 | [Essay Session & Timer](./phase-03-essay-session-timer.md) | Pending |
| 4 | [Results & Integration](./phase-04-results-integration.md) | Pending |
| 5 | [i18n & Polish](./phase-05-i18n-polish.md) | Pending |

## Key Decisions

- **Timer**: component-local state; `fullTestTimerStartedAt` (Unix ms) persisted to Zustand + `localStorage` key `wb_full_test_start` so timer survives page refresh
- **Time-up auto-submit**: empty essays are submitted as-is; AI returns a low band or error shown in results — no special handling needed
- **Quota**: always deduct 2 credits (committed at session start); if Task 2 grading fails after Task 1 succeeds, user still loses 2 — no rollback
- **Full test costs 2 quota credits** — guard entry when `quota.remaining < 2`
- **Random pick**: call existing `fetchWritingQuestions({ task, limit: 20 })` client-side pick — no new API endpoint
- **Grading**: reuse `submitForGrading` twice sequentially; show progress overlay between calls
- **Routes**: flat files `_fullscreen/full-test.tsx` + `_fullscreen/full-test.results.tsx`
- **Sidebar nav**: link to `/questions?tab=full-test`; questions route reads `?tab` search param to pre-select the Full Test tab

## Dependencies

None — builds on existing grading, quota, and question-fetch infrastructure.
