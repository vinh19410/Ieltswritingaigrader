---
title: "Share CTA prominence on grading results"
description: "Add top Share action bar on GradingResults while keeping bottom CTA; reuse dialog and query state."
status: completed
priority: P2
effort: 3h
branch: feat/issue-35-share-cta-prominence
tags: [web, ui, share, grading-results, issue-35]
created: 2026-07-20
---

# Share CTA prominence on grading results

## Goal

Users discover Share without scrolling: prominent top CTA on `/results` and saved submission detail, while bottom outline Share + New Essay stay for post-reading convenience.

## Source

- GitHub: https://github.com/vinh19410/Ieltswritingaigrader/issues/35
- Approved design: top action bar + existing bottom CTA (Approach A)
- Ship mode: beta (`develop`)

## Route

**feature** via `/ak:cook --tdd --auto`

## Phases

| Phase | File | Status | Progress |
|-------|------|--------|----------|
| 01 | [phase-01-share-visibility-dialog-variants.md](./phase-01-share-visibility-dialog-variants.md) | completed | 100% |
| 02 | [phase-02-top-action-bar-grading-results.md](./phase-02-top-action-bar-grading-results.md) | completed | 100% |
| 03 | [phase-03-i18n-typecheck-validation.md](./phase-03-i18n-typecheck-validation.md) | completed | 100% |

## Acceptance criteria

- [x] Share visible without scrolling on `/results` when `submissionId` exists
- [x] Share visible without scrolling on saved submission detail
- [x] Top CTA more prominent than bottom outline CTA (`default` vs `outline`)
- [x] Both CTAs open same enable/disable + copy-link dialog behavior
- [x] Toggle/copy from either CTA reflects shared TanStack Query share state
- [x] No Share CTA on `readOnly` shared pages or results without `submissionId`
- [x] New Essay + bottom actions unchanged
- [x] Mobile/tablet: heading + full-width Share stack; no overflow over score cards
- [x] Dialog form control IDs are instance-safe when two dialogs mount

## Out of scope

- Share API / URL contracts
- Floating/sticky Share
- Moving Share into Overall Band card
- New Essay placement changes
- E2E Playwright specs (none exist for this path yet)

## Dependencies

- Existing: `ShareSubmissionDialog`, `canShareSubmission`, `ResultActionsSection`, `GradingResults`
- No API/backend changes

## Risks

- Duplicate dialog state → shared query key `["submission-share", submissionId]`; local open state per instance
- Hardcoded `id="share-enabled"` / `share-url` → `useId()` per dialog instance
- Visual competition with score → compact bar, primary button only, no banner

## Validation / red-team

See `reports/validation.md` and `reports/red-team.md`. Plan locked to issue #35 approved design; no open product questions.
