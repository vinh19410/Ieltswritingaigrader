---
title: Task Countdown Submit Warning
created: 2026-06-30
type: technical-journal
---

# Task Countdown Submit Warning

**Date**: 2026-06-30 09:27  
**Severity**: Medium  
**Component**: EssaySubmission / WritingTimer  
**Status**: Resolved

## What Happened

We replaced the old standalone writing timer with task-specific countdowns: Task 1 now runs for 20:00, Task 2 for 40:00. The last 5 minutes now flash red with a visible text cue on every viewport. At 00:00, `EssaySubmission` opens an `AlertDialog` with `Submit now` and `Continue writing`.

The submit path had to be split so forced submit can bypass the manual 50-word threshold without punching through the sample-mode guard. That separation mattered more than it looked at first.

## The Brutal Truth

This was not just a timer tweak. It was a deadline UX change with enough edge cases to break grading flow if we got it wrong. The annoying part is that the first review pass caught exactly the kinds of mistakes that would have embarrassed us later: sample-mode forced submit leaking through, and the warning being invisible on mobile. We would have shipped a broken emergency path and a half-hidden warning.

## Technical Details

- `pnpm --filter @writebuddy/web typecheck`: pass
- `pnpm run typecheck`: pass
- `pnpm run check`: pass
- Tester subagent: `DONE`
- Code-reviewer: first pass flagged sample-mode forced submit and hidden mobile cue; both fixed, re-review `DONE`
- Vite dev server returned `200` at `http://127.0.0.1:9000/`
- Browser click-through of the expired modal was not done because the submit route is auth-gated

## What We Tried

- Kept Full Test on its existing shared 60-minute timer instead of forcing the new countdown into a mode that should not use it.
- Extracted the submit payload builder so the timeout path could reuse the real payload without reusing the wrong gate checks.
- Added i18n copy in EN and VI rather than hardcoding warning text.

## Root Cause Analysis

The root mistake was treating expiry as a UI problem instead of a submission-policy problem. Once the timer hit zero, the code needed a different authorization path, not just a different button state.

## Lessons Learned

- Deadline UX needs explicit policy boundaries, not ad hoc conditionals.
- If a fallback action exists, verify both desktop and mobile affordances before review.
- Forced submit logic must be split from manual submit logic early, or the threshold checks get tangled and brittle.

## Next Steps

- Keep the timeout modal flow covered in an authenticated browser session when route access allows it.
- Treat the sample-mode guard as non-negotiable in any future forced-submit path.
- No remaining implementation work is open for this task.

**Status:** DONE  
**Summary:** Wrote the completed-task journal entry for the task countdown submit warning change, including the review catch, validation, and the auth-gated browser QA limitation.  
**Concerns/Blockers:** None
