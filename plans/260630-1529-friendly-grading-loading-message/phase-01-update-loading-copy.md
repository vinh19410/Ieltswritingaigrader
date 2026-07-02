---
phase: 1
title: "Update Loading Copy"
status: completed
priority: P3
effort: "20m"
dependencies: []
---

# Phase 1: Update Loading Copy

## Context Links

- Normal submit UI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Full Test submit UI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx`
- Normal submit i18n: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json`
- Normal submit i18n: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json`
- Full Test i18n: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json`
- Full Test i18n: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json`

## Overview

Replace terse grading text with a friendly two-line loading state. Preserve short text where `gradingInProgress` is reused inside the submit button.

## Key Insights

- `EssaySubmission.tsx` uses `t('gradingInProgress')` in two places: overlay and submit button.
- Long copy in that existing key would make the button too wide.
- Add a separate overlay hint key instead of overloading the button label.
- Validation selected exact helper key names: `gradingInProgressHint` and `fullTest.session.gradingFullTestHint`.

## Requirements

- Functional: normal grading overlay says grading may take 1-2 minutes and asks user not to turn off screen/close page.
- Functional: Full Test overlay gives same reassurance for the two-task grading flow.
- Non-functional: no backend, contract, quota, or grading behavior changes.
- Non-functional: EN and VI locale keys stay aligned.

## Architecture

UI state stays unchanged. Existing `isGrading` and `step === "submitting"` overlays render one extra `<p>` helper line from i18n.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx` - render helper text under spinner title.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx` - render Full Test helper text under spinner title.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json` - add normal submit hint.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json` - add English equivalent.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json` - add Full Test hint.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json` - add English equivalent.

## Implementation Steps

1. Keep normal button copy short: `Đang chấm bài...` / `Grading essay...`.
2. Add normal overlay hint key `gradingInProgressHint`:
   - VI: `Quá trình này thường mất 1-2 phút. Vui lòng không tắt màn hình hoặc đóng trang.`
   - EN: `This usually takes 1-2 minutes. Please keep this screen open.`
3. Render hint only in the normal submit overlay, not inside the button.
4. Update Full Test title and add hint key `fullTest.session.gradingFullTestHint`:
   - VI title: `Đang chấm Full Test...`
   - VI hint: `Có thể mất 1-2 phút vì hệ thống chấm cả Task 1 và Task 2. Vui lòng không tắt màn hình hoặc đóng trang.`
   - EN title/hint equivalent.
5. Use compact text classes, centered width, and muted foreground so overlay reads cleanly on mobile.

## Todo List

- [x] Update normal submit i18n keys.
- [x] Update Full Test i18n keys.
- [x] Add helper line to normal grading overlay.
- [x] Add helper line to Full Test grading overlay.

## Success Criteria

- [x] Normal submit overlay shows friendly 1-2 minute message.
- [x] Full Test submit overlay shows friendly 1-2 minute message.
- [x] Submit button remains short and does not wrap awkwardly.
- [x] No API behavior changes.

## Risk Assessment

Risk: long Vietnamese text may overflow on small screens.
Mitigation: constrain helper text with `max-w-sm`, centered text, and use a separate line.

Risk: locale key missing in one language.
Mitigation: add matching EN/VI keys in same namespace currently used by each component.

## Security Considerations

No sensitive data, auth, quota, payment, or API surface change.

## Next Steps

Completed. Verification tracked in Phase 2.

<!-- Updated: Validation Session 1 - exact helper key names confirmed -->
<!-- Updated: Cook Session 2 - implementation complete -->
