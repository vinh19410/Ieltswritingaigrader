---
title: "Task Countdown Submit Warning"
description: "Add IELTS Task 1/Task 2 countdown timers with last-5-minute red flashing and an expired-time warning choice."
status: completed
priority: P2
effort: 4h
branch: "codex/hide-leaderboard-menu"
tags: [feature, frontend, timer, submission]
blockedBy: []
blocks: []
created: "2026-06-30T02:00:59.879Z"
createdBy: "ck:plan"
source: skill
---

# Task Countdown Submit Warning

## Overview

Add countdown behavior to the writing submit editor:

- Task 1: 20 minutes
- Task 2: 40 minutes
- Last 5 minutes: countdown flashes red and remains readable
- Time up: show warning popup, user chooses submit current draft or continue writing and submit later

Scope decision: standalone `/submit/$questionId` and `/submit/custom` get the 20/40-minute task timers. Full Test stays unchanged: one shared 60-minute test, then the test stops.

## Scope Challenge

- Existing code: `WritingTimer` counts up in `EssaySubmission`.
- Minimum changes: update existing timer components and submit flow; no API, contract, quota, or route changes.
- Complexity: 4 frontend/i18n files, no new dependencies, no new services.
- Selected mode: fast.

## Cross-Plan Dependencies

| Relationship | Plan | Status | Notes |
| --- | --- | --- | --- |
| Out of scope | `260628-1515-full-test-mode` | completed | Do not change Full Test 60-minute timer or time-up behavior. |
| None | `260629-1615-full-test-question-picker-pagination` | pending | Same feature area, different files; no blocking dependency. |
| None | `260605-1336-fullscreen-exam-mode` | pending/stale | Route is already fullscreen in current code; avoid unrelated route/layout work. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Audit Timer Surface](./phase-01-audit-timer-surface.md) | Completed |
| 2 | [Implement Countdown Warning Flow](./phase-02-implement-countdown-warning-flow.md) | Completed |
| 3 | [Verify Timed Submission](./phase-03-verify-timed-submission.md) | Completed |

## Dependencies

- React state/effects only; no backend dependency; use existing Radix `AlertDialog`.
- Existing i18n namespace: `submission` for submit editor copy.

## Affected Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-timer.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json`

## Success Criteria

- Task 1 submit page starts at `20:00`; Task 2 starts at `40:00`.
- Countdown flashes red only during the final 5 minutes and includes text cue, not color alone.
- At `00:00`, popup appears once.
- "Submit now" submits current draft even under the normal 50-word manual button threshold.
- "Continue writing" closes popup, keeps editor editable, prevents repeated popup loop, and user can submit later.
- `pnpm --filter @writebuddy/web typecheck` passes.

## Unresolved Questions

None.

## Validation Log

### Session 2 — 2026-06-30
**Trigger:** Project-management sync-back after implementation completion.
**Questions asked:** 0. Browser click-through of expired modal not performed; submit route is auth-gated.

#### Verification Results
- **Tier:** Standard
- **Claims checked:** plan metadata, phase statuses, checkbox completion, validation notes
- **Verified:** completed
- `pnpm --filter @writebuddy/web typecheck` passed before and after review fixes.
- `pnpm run typecheck` passed before and after review fixes.
- `pnpm run check` passed before and after review fixes.
- Tester subagent status: `DONE`.
- Code-reviewer subagent status: `DONE_WITH_CONCERNS` first pass, then `DONE` after fixes.
- Vite dev server responded `200` at `http://127.0.0.1:9000/`.
- Manual browser click-through of expired modal was not performed because the submit route is auth-gated.

#### Scope / Status Notes
- Phase 1 complete: timer surface audited and mapped.
- Phase 2 complete: standalone countdown, warning state, and submit-time dialog flow implemented.
- Phase 3 complete: typecheck, check, and review gates passed; browser modal path not directly clicked due auth gate.
- Docs impact: minor; docs-manager updated evergreen docs and left unrelated deployment-guide changes untouched.

### Session 1 — 2026-06-30
**Trigger:** User requested `/ck:plan validate`.
**Questions asked:** 0. User already confirmed Full Test is out of scope.

#### Verification Results
- **Tier:** Standard
- **Claims checked:** 18
- **Verified:** 18 | **Failed:** 0 | **Unverified:** 0

Evidence:
- `WritingTimer` exists and currently counts up with pause/reset controls: `apps/web/src/app/components/essay-submission/writing-timer.tsx:5`.
- `EssaySubmission` owns task type, sections, submit payload, and the current `totalWords < 50` manual-submit guard: `apps/web/src/app/components/EssaySubmission.tsx:86`, `apps/web/src/app/components/EssaySubmission.tsx:136`, `apps/web/src/app/components/EssaySubmission.tsx:319`.
- `hideWritingTimer` already gates timer rendering: `apps/web/src/app/components/EssaySubmission.tsx:41`, `apps/web/src/app/components/EssaySubmission.tsx:301`.
- Full Test passes `hideWritingTimer`, so standalone countdown/dialog logic can be excluded from Full Test: `apps/web/src/app/components/full-test-session.tsx:160`, `apps/web/src/app/components/full-test-session.tsx:167`.
- Contract allows short/empty essay content at schema level because `content` has `max(5000)` and no `min`: `packages/contracts/src/grading-contracts.ts:12`.
- Radix `AlertDialog` wrapper and `submission` i18n namespace exist: `apps/web/src/app/components/ui/alert-dialog.tsx:145`, `apps/web/src/i18n/index.ts:21`.

#### Confirmed Decisions
- Full Test unchanged: keep the current shared 60-minute test and time-up behavior.
- Scope: implement countdown/popup only for standalone submit editor.
- No API/contract/quota changes.

#### Action Items
- [x] Add Phase 2 guard: timer/dialog logic only active when `hideWritingTimer` is false.

#### Impact on Phases
- Phase 2 updated to prevent indirect Full Test behavior changes through shared `EssaySubmission`.
- Phase 3 already verifies no Full Test files changed.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-audit-timer-surface.md`, `phase-02-implement-countdown-warning-flow.md`, `phase-03-verify-timed-submission.md`.
- Decision deltas checked: 2 — Full Test out of scope; timer/dialog gated by `hideWritingTimer`.
- Reconciled stale references: 1 — Phase 2 now states the `hideWritingTimer` guard.
- Unresolved contradictions: 0.
