---
phase: 2
title: "Validate Result Flow"
status: completed
effort: ""
priority: P2
dependencies: [1]
---

# Phase 2: Validate Result Flow

## Overview

Run focused compile checks and manual UI verification for the result-page summary/action changes.

## Requirements

- Functional: verify normal result page still renders for typed and file/custom result paths.
- Functional: verify the summary image is visible without layout overflow.
- Functional: verify no revise action remains in the normal result page action row.
- Non-functional: no TypeScript errors; no broad app regressions from prop removal.

## Architecture

Validation should focus on the web workspace because this plan touches only React/Zustand UI code. No API test is required unless implementation unexpectedly changes API-client or contract files.

## Related Code Files

- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/app-flow-store.ts`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-feedback-sections.tsx`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_app/results.tsx`

## Implementation Steps

1. Run:
   ```bash
   pnpm --filter @writebuddy/web typecheck
   ```
2. If the change touches shared contracts unexpectedly, also run:
   ```bash
   pnpm run typecheck
   ```
3. Optional browser smoke when dev server is already available:
   - Submit a custom Task 1 prompt with a prompt image and typed essay.
   - Confirm `/results` summary shows image, prompt, `Task 1`, and capitalized type.
   - Confirm only **Nộp bài khác** appears in the bottom actions.
4. Optional published Task 1 smoke:
   - Select a Task 1 question that has `imageUrl`.
   - Submit and confirm summary image renders.
5. Document any unrelated existing failures exactly; do not weaken checks.

## Success Criteria

- [x] `pnpm --filter @writebuddy/web typecheck` passes.
- [x] No TypeScript references to removed `onReviseEssay` prop remain.
- [x] `/results` still compiles for all existing callers: normal route, submission detail, full-test results.
- [x] Manual or code-level verification confirms summary image rendering is bounded and responsive.
- [x] No docs update needed beyond this plan.

## Risk Assessment

- Risk: no existing E2E coverage for this UI. Mitigation: focused typecheck plus manual smoke path if implementation session has a running web app.
- Risk: custom file grading result only sets revision content after API returns extracted essay. Mitigation: image summary comes from selected custom question, independent of extracted essay content.

## Security Considerations

No security-sensitive path touched. Do not inspect `.env` or secrets for this validation.
