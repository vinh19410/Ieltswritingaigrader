---
phase: 2
title: "Implement Countdown Warning Flow"
status: completed
priority: P1
effort: "2.5h"
dependencies: [1]
---

# Phase 2: Implement Countdown Warning Flow

## Context Links

- Submit editor: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Timer component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-timer.tsx`
- Alert dialog primitive: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ui/alert-dialog.tsx`
- Submit copy EN: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json`
- Submit copy VI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json`

## Overview

Implement task-duration countdown in the submit editor, warning flash in final 5 minutes, and the expired-time popup actions.

## Key Insights

- Keep KISS: update existing `WritingTimer`; do not introduce a timer service.
- Use existing `AlertDialog`; no new UI dependency.
- Use `motion-safe:animate-pulse` or equivalent so the red warning is visible but not excessive.
- Forced submit should reuse the same payload builder but skip `totalWords < 50`.
- Timer and warning dialog must only be active when `hideWritingTimer` is false.

## Requirements

- Functional: Task 1 countdown starts at 20 minutes.
- Functional: Task 2 countdown starts at 40 minutes.
- Functional: final 5 minutes flashes red and shows warning text.
- Functional: at zero, show popup with "Submit now" and "Continue writing".
- Functional: continue path leaves editor unlocked and avoids reopening popup.
- Functional: submit-now path submits current sections even if incomplete.
- Non-functional: timer stops at `00:00`, not negative.
- Non-functional: no essay draft persistence added.

## Architecture

`EssaySubmission` should own the time-up decision because it already owns submit payload creation and section state.
Keep countdown state tied to visible standalone timers only: when `hideWritingTimer` is true, do not mount countdown-driven dialog logic.

Suggested shape:

```ts
const TASK_COUNTDOWN_SECONDS = { task1: 20 * 60, task2: 40 * 60 } satisfies Record<WritingTaskType, number>;

function buildEssayPayload({ allowIncomplete }: { allowIncomplete: boolean }) {
  // Reuse existing payload fields.
  // If allowIncomplete=false, keep current empty/question guard.
  // If allowIncomplete=true, submit current content as-is when question exists.
}
```

`WritingTimer` becomes a countdown renderer:

- props: `taskType`, `resetKey`, `onTimeUp`
- internal state: remaining seconds, didFireTimeUp
- warning state: `remainingSeconds <= 300 && remainingSeconds > 0`
- expired state: `remainingSeconds === 0`

Out of scope:

- Do not edit Full Test session or countdown files.
- Full Test remains one 60-minute test and stops at time-up as currently implemented.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-timer.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json`

## Implementation Steps

1. Replace count-up `WritingTimer` state with countdown state and task-based duration.
2. Add visual states: normal, warning, expired; keep `tabular-nums` and `aria-live="polite"`.
3. In `EssaySubmission`, extract payload builder used by both manual submit and time-up submit.
4. Add `timeUpDialogOpen` and `timeUpAcknowledged` state.
5. Wire `WritingTimer` `onTimeUp` to open dialog once, only when `hideWritingTimer` is false.
6. Add `AlertDialog` markup inside `EssaySubmission`.
7. "Submit now": call forced submit builder with current draft and close dialog.
8. "Continue writing": close dialog, set acknowledged flag, keep form editable.
9. Preserve manual submit button disabled behavior unless product wants to remove 50-word guard.
10. Add EN/VI i18n keys for timer warning, expired label, dialog title/body/buttons.
11. Confirm no Full Test files changed.

## Todo List

- [x] Convert existing timer to task countdown.
- [x] Add one-shot warning modal in submit editor.
- [x] Add forced-submit path bypassing word-count threshold.
- [x] Add EN/VI copy.
- [x] Confirm Full Test files remain untouched.

## Success Criteria

- [x] Task 1 shows `20:00` on new submit session.
- [x] Task 2 shows `40:00` on new submit session.
- [x] Timer flashes red and shows text in final 5 minutes.
- [x] Popup appears once at `00:00`.
- [x] Submit-now sends current section content even when under 50 words.
- [x] Continue-writing lets user keep typing and manually submit later.
- [x] Existing sample essay mode, custom-question badges, and revision loading still work.
- [x] Full Test stays unaffected because it passes `hideWritingTimer`.

## Risk Assessment

- Risk: submit-now fires twice from timer and button. Mitigation: use existing mutation pending state plus local one-shot ref/state.
- Risk: dialog blocks keyboard users. Mitigation: use Radix AlertDialog actions and clear labels.
- Risk: user chooses continue, then timer remains red forever. Mitigation: expired state displays `00:00` with expired copy; no repeated modal.

## Security Considerations

No new auth or data exposure. Do not include essay text in logs, localStorage, or query params.

## Next Steps

Proceed to Phase 3 verification after implementation compiles.

## Validation Log

### Session 2 — 2026-06-30
- Status synced to completed after code-path verification and review fixes.
- Forced submit and continue-writing behavior validated without touching Full Test flow.
