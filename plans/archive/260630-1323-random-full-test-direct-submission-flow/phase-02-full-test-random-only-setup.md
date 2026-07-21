---
phase: 2
title: "Full Test random-only setup"
status: completed
priority: P1
dependencies: [1]
---

# Phase 2: Full Test random-only setup

## Overview

Remove the manual Full Test question picker path and make random Task 1 + Task 2 the only Full Test setup option.

## Requirements

- Functional: clicking Full Test setup starts/loads random question selection only, then shows confirm/start or directly starts depending final UX choice.
- Functional: random picker still pulls API questions with fallback local questions.
- Functional: quota warning remains before random selection when paywall is active.
- Non-functional: delete unused manual picker UI paths from the setup screen to reduce complexity.

## Architecture

Simplify `FullTestSetup` state from multi-step mode/manual picker/random confirm to random loading + selected pair confirmation. `QuestionPicker` may remain in `full-test-setup-parts.tsx` only if used elsewhere; otherwise remove unused exports in implementation cleanup.

Suggested UX:

1. Full Test tab shows one primary card/button: "Random đề Full Test".
2. User clicks it; API fetches Task 1 and Task 2 candidates in parallel.
3. App picks one of each, shows two previews, then `Start full test`.
4. Back/reset lets user randomize again.

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-setup.tsx`
- Modify: `apps/web/src/app/components/full-test-setup-parts.tsx`
- Modify: `apps/web/src/app/components/question-selection.tsx` if copy/layout around the Full Test tab references manual choice.
- Modify: locale files under `apps/web/src` if labels live there.

## Implementation Steps

1. Remove `SetupStep` variants for `pick-task1` and `pick-task2`.
2. Remove imports and render branches for `MousePointerClick`, `ArrowLeft`, and `QuestionPicker` if no longer used.
3. Keep `handleRandom` but rename to intention-revealing handler if useful.
4. Update setup copy so user sees only random option.
5. Keep confirm preview with both selected questions.
6. Ensure fallback question behavior remains when API request fails or returns empty arrays.
7. Remove dead translation keys only if safe and not shared.

## Success Criteria

- [x] Full Test setup displays no manual selection option.
- [x] User can generate a random pair and start Full Test.
- [x] Quota warning still blocks when remaining credits < 2 and paywall is enabled.
- [x] TypeScript has no unused imports or unreachable branches.

## Risk Assessment

- Risk: removing `QuestionPicker` breaks another import. Mitigation: search usages before deleting.
- Risk: random fetch failure blocks demo. Mitigation: preserve local fallback arrays exactly as current random path does.
