---
title: "Friendly Grading Loading Message"
description: "Make essay-grading loading states clearer and friendlier while preserving compact submit-button copy."
status: completed
priority: P3
effort: "30m"
branch: "codex/hide-leaderboard-menu"
tags: [frontend, ux, i18n]
blockedBy: []
blocks: []
created: "2026-06-30T08:30:00.893Z"
createdBy: "ck:plan"
source: skill
---

# Friendly Grading Loading Message

## Overview

Update the grading loading copy for normal essay submit and Full Test submit. Keep button labels short; add friendly overlay helper text that says grading may take 1-2 minutes and asks users to keep the screen open.

Mode: fast. Reason: copy-only UI change, known files, no backend/API risk.

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|-------------|------|--------|
| Related only | `260630-0859-task-countdown-submit-warning` | completed |
| Related only | `260628-1515-full-test-mode` | completed |

No blocking dependency detected. Pending broad grading plans do not need output from this UI copy change.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Update Loading Copy](./phase-01-update-loading-copy.md) | Completed |
| 2 | [Verify Copy Rendering](./phase-02-verify-copy-rendering.md) | Completed |

## Dependencies

- `react-i18next` locale files remain source of truth for user-facing copy.
- Verification should run `pnpm --filter @writebuddy/web typecheck`.

## Validation Log

### Session 1 - 2026-06-30
**Trigger:** `/ck:plan validate`
**Questions asked:** 0

#### Verification Results
- **Tier:** Light
- **Claims checked:** 10
- **Verified:** 10 | **Failed:** 0 | **Unverified:** 0

Verified claims:
1. `EssaySubmission.tsx` normal grading overlay exists and renders `t('gradingInProgress')` while `isGrading` is true - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx:298`.
2. Same `gradingInProgress` key is reused inside the submit button, so long copy would affect button layout - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx:413`.
3. Vietnamese normal submit key exists - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json:29`.
4. English normal submit key exists - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json:29`.
5. Full Test submitting overlay exists and renders `fullTest.session.gradingFullTest` - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx:148`.
6. Vietnamese Full Test grading key exists - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json:100`.
7. English Full Test grading key exists - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json:100`.
8. Full Test embeds `EssaySubmission` with `hideSubmitButton`, so normal submit button copy does not affect Full Test editor - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx:160`.
9. Web package typecheck command exists - verified at `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json:12`.
10. Current locale JSON files parse successfully with `python3 -m json.tool`.

#### Confirmed Decisions
- Scope: keep plan scope as normal submit + Full Test. Rationale: both are primary grading waits, copy-only, no API risk.
- Key naming: use `gradingInProgressHint` in `submission.json` and `gradingFullTestHint` under `fullTest.session` in `common.json`.

#### Action Items
- [x] Add the two helper i18n keys in EN/VI.
- [x] Render helper keys only inside overlays, not inside buttons.

#### Impact on Phases
- Phase 1: add exact helper key names to implementation steps.
- Phase 2: verify those exact key names and JSON parse.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-update-loading-copy.md`, `phase-02-verify-copy-rendering.md`
- Decision deltas checked: 2
- Reconciled stale references: 0
- Unresolved contradictions: 0

### Session 2 - 2026-06-30
**Trigger:** `/ck:cook plans/260630-1529-friendly-grading-loading-message/plan.md --auto`
**Questions asked:** 0

#### Implementation Results
- **Status:** Completed
- **Files changed:** 6 web UI/i18n files
- **Phases completed:** 2/2

Completed work:
1. Added `gradingInProgressHint` to EN/VI normal submission locales.
2. Added `fullTest.session.gradingFullTestHint` to EN/VI common locales.
3. Rendered helper copy only in normal and Full Test grading overlays.
4. Preserved compact button copy through existing `gradingInProgress`.
5. Added `role="status"` and `aria-live="polite"` to loading message wrappers.

Verification:
- `python3 -m json.tool` passed for all touched locale JSON files.
- `pnpm --filter @writebuddy/web typecheck` passed.
- `git diff --check` passed for scoped files.
- Tester subagent: DONE, no blockers.
- Code-reviewer subagent: DONE, no blockers.
- UI/UX review concerns resolved.

Unresolved questions: None.
