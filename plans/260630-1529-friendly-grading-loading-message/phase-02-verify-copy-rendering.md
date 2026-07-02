---
phase: 2
title: "Verify Copy Rendering"
status: completed
priority: P3
effort: "10m"
dependencies: [1]
---

# Phase 2: Verify Copy Rendering

## Context Links

- Web package: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`
- Root scripts: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Normal submit UI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Full Test submit UI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx`

## Overview

Verify TypeScript/i18n compatibility and visual copy fit after the loading message update.

## Key Insights

- Web package has `typecheck`: `tsc --noEmit -p tsconfig.json`.
- Root has no dedicated lint script; use web typecheck as compile gate.
- This change is copy/UI only, so no API tests are required.

## Requirements

- Functional: both loading overlays display the new helper message.
- Non-functional: TypeScript passes for the web app.
- Non-functional: text is readable on mobile and desktop.

## Architecture

Verification stays local to the web package. No server or database required.

## Related Code Files

- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/submission.json`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/submission.json`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json`

## Implementation Steps

1. Run `pnpm --filter @writebuddy/web typecheck`.
2. If typecheck fails from touched files, fix before finishing.
3. Confirm all touched JSON files still parse.
4. Manually inspect normal grading overlay structure in `EssaySubmission.tsx`:
   - spinner
   - short title
   - friendly helper line from `gradingInProgressHint`
5. Manually inspect Full Test overlay structure in `full-test-session.tsx`:
   - spinner
   - short title
   - friendly helper line from `fullTest.session.gradingFullTestHint`
6. Confirm no generated route files or unrelated docs changed.

## Todo List

- [x] Run web typecheck.
- [x] Parse changed locale JSON files.
- [x] Inspect normal loading copy fit.
- [x] Inspect Full Test loading copy fit.
- [x] Confirm git diff only includes intended files.

## Success Criteria

- [x] `pnpm --filter @writebuddy/web typecheck` passes.
- [x] New VI message mentions 1-2 minutes and not turning off screen.
- [x] EN copy is equivalent.
- [x] Diff is limited to UI/i18n files.

## Risk Assessment

Risk: user expected only normal submit, not Full Test.
Mitigation: Full Test uses same grading wait pattern; copy-only update keeps behavior unchanged and consistent.

Risk: typecheck unrelated failure exists.
Mitigation: report as unrelated if it pre-exists and touched files are clean.

## Security Considerations

No security impact.

## Next Steps

Plan complete. No follow-up needed.

<!-- Updated: Validation Session 1 - verification includes helper key names and JSON parse -->
<!-- Updated: Cook Session 2 - verification complete -->
