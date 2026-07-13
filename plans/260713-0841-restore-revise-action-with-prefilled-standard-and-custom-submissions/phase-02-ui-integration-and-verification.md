---
phase: 2
title: "UI integration and verification"
status: completed
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: UI integration and verification

## Overview

Wire the reviewed helpers through normal results, questions search, and the custom form. Keep revise optional so Full Test and submission detail remain unchanged.

## Requirements

- Functional: normal results render both actions; revise never calls `resetFlow()`.
- Functional: regular/fallback opens submit route; custom opens custom tab and hydrates prior context only with `revise=true`.
- Functional: custom revision submit preserves current grading result until new result succeeds.
- Functional: a direct standard submit stores the fetched question so its normal result also exposes revision.
- UX/i18n: Vietnamese action label is `Viết lại`; English key remains compatible.

## Architecture

`ResultsRoute` computes an optional callback. `GradingResults` and `ResultActionsSection` pass/render it conditionally. `/questions` validates revision search, configures `useGradingSubmission({ isRevision: true })`, and passes a keyed custom draft through `QuestionSelection` to `CustomQuestionSetup`.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/routes/_app/results.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/routes/_app/questions.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/routes/_fullscreen/submit.$questionId.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/app/components/GradingResults.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/app/components/grading-results-feedback-sections.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/app/components/question-selection.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/app/components/custom-question-setup.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/i18n/locales/vi/common.json`

## Tests Before

1. Keep Phase 1 helper/store tests red until prop/search/form integration contracts exist.
2. Add source-level boundary assertions only if needed to prove Full Test/history do not receive revise callback; do not add a DOM test dependency.

## Refactor

1. Add optional `onReviseEssay` prop through normal results action chain.
2. Use helper destination; preserve current new-essay reset handler unchanged.
3. Parse optional revision search in both question and submit routes.
4. Sync fetched standard questions into flow state only when the cached selection is missing/different.
5. Hydrate custom form from pure draft with keyed remount; keep raw file outside the seed and component state starts `null`.
6. Use revision-safe selected-question action only in revision mode.
7. Update Vietnamese label to `Viết lại`.

## Tests After

1. Pass focused and full web Node tests.
2. Pass web typecheck, root check/build, `git diff --check`.
3. Run local code review, ship PR, then PR review/fix/reply and wait for terminal green checks.

## Implementation Steps

1. Wire action/navigation from results without touching Full Test callers.
2. Wire guarded custom revision search and hydration.
3. Verify custom typed/file resubmission and normal clean visit semantics.
4. Complete review, docs-impact decision, issue/PR lifecycle labels.

## Todo

- [x] Add optional revise action chain.
- [x] Add question-route revision search and custom hydration.
- [x] Update i18n label.
- [x] Pass all validation and review gates.

## Success Criteria

- [x] All seven issue acceptance criteria pass.
- [x] Full Test and submission history still render only their existing actions.
- [x] No scoring, rewrite, API contract, persistence, or dependency changes.
- [x] PR reviewed/fixed/replied and labeled `ready to ship stable`.

## Verification Evidence

- Web Node tests: 40/40 pass.
- API file-extraction boundary: 6/6 pass.
- Workspace check: 8/8 Turbo tasks pass.
- Local pending review: 9/10, 0 Critical, 0 Important, Approve.
- PR #26 review: no actionable findings; self-PR approval downgraded to a formal comment by GitHub.
- GitHub checks: none configured/reported for the branch; PR remains mergeable.
- Browser smoke: not available because the repo has no Playwright specs or deterministic authenticated harness.

## Regression Gate

```bash
pnpm --filter @writebuddy/api exec tsx --test "$PWD"/apps/web/test/*.test.ts
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/web typecheck
pnpm run check
git diff --check
```

## Risk Assessment

- Risk: optional prop leaks revise into Full Test/history. Mitigate by passing it only from `_app/results.tsx` and reviewing every `GradingResults` caller.
- Risk: custom draft state persists when search changes. Mitigate with a fresh/revision key and pure defaults.

## Security Considerations

- No new external input boundary, persistence, auth, or upload handling. Keep existing file validation/extraction unchanged.
