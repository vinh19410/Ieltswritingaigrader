---
title: "Grading UX Device Guard Rewrite Score"
description: "TDD plan for grading-result UX, product-surface device guard, deduped inline errors, full-sentence corrections, and improved-essay overall score."
status: completed
priority: P2
branch: "develop"
tags: [feature, frontend, backend, api]
blockedBy: []
blocks: [
  260707-1543-grading-feedback-improvements,
  260705-1836-grading-feedback-ux-enhancement
]
created: "2026-07-08T13:35:43.313Z"
createdBy: "ck:plan"
source: skill
---

# Grading UX Device Guard Rewrite Score

## Overview

Implement the brainstorm-approved cohesive path for grading UX:
criterion tabs keep criterion color when inactive/active, essay-highlight clicks open the matching criterion tab, product app surfaces block unsupported phones and ask portrait tablets to rotate, iPad Air landscape gets split UI, grading errors are deduped across criteria, corrections become complete contextual sentences, and the improved essay card shows upgraded overall band.

Brainstorm source: [grading UX device guard rewrite score report](../reports/brainstorm-260708-2027-grading-ux-device-guard-rewrite-score-report.md)

## Scope Challenge

- Existing code: grading contracts, rewrite service, prompt module, quote alignment, criterion styles, tabs, annotation model, media-query hook, `_app` and `_fullscreen` route groups already exist.
- Minimum changes: extend rewrite score metadata; add deterministic post-alignment error dedupe; adjust prompt correction wording; add product-only guard wrapper; control criterion tabs from result state.
- Complexity: expected 9-12 touched files, 1-2 small helper/components. Acceptable because requirements span API contract, grading prompt, rewrite cache, and routed UI surfaces.
- Selected mode: HOLD SCOPE. User-approved brainstorm scope; no expansion.

## Cross-Plan Dependencies

| Relationship | Plan | Status | Reason |
| --- | --- | --- | --- |
| Blocks | `260707-1543-grading-feedback-improvements` | pending | New plan covers rewrite score, dedupe, and criterion coloring with broader TDD scope. |
| Blocks | `260705-1836-grading-feedback-ux-enhancement` | pending | New plan covers overlapping feedback UX and tab behavior. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contracts And Rewrite Score](./phase-01-contracts-and-rewrite-score.md) | Completed |
| 2 | [Prompt And Error Normalization](./phase-02-prompt-and-error-normalization.md) | Completed |
| 3 | [Device Guard And Responsive Split](./phase-03-device-guard-and-responsive-split.md) | Completed |
| 4 | [Criterion Tab Navigation](./phase-04-criterion-tab-navigation.md) | Completed |
| 5 | [Validation And Docs](./phase-05-validation-and-docs.md) | Completed |

## Dependencies

Sequential by default:

1. Contract/rewrite score first so API and web agree on response shape.
2. Prompt/error normalization next so frontend receives stable, deduped annotations.
3. Device guard and split layout can run after contract work, but before final visual validation.
4. Criterion tab navigation depends on stable criterion fields and matched annotation ids.
5. Validation/docs closes the loop.

## Acceptance Criteria

- [x] Four criterion tabs show their criterion color even inactive; active tab is stronger and has visible border.
- [x] Clicking a highlighted essay error opens the matching criterion tab and keeps the clicked highlight active briefly.
- [x] Product app surfaces show unsupported notice on phone-sized coarse-pointer devices; landing/auth/legal remain reachable.
- [x] Tablet portrait shows rotate-to-landscape notice; tablet landscape renders app.
- [x] iPad Air landscape uses two-column/split product UI where grading and writing surfaces support it.
- [x] Duplicate aligned error spans do not appear in multiple categories or criteria.
- [x] Error `correction` prompt examples require a complete sentence with surrounding context, not an isolated phrase.
- [x] Improved essay card displays `upgradedOverallBand`, 4 criterion bands, and word count for fresh and complete cached rewrites.

## Completion Notes

- Completed: 2026-07-08
- Docs impact: major
- Validation: API grading tests, web targeted tests, contract/API/web/root typecheck, root check, and Playwright viewport smoke passed.
- Review follow-up: stale cached rewrite overall is now derived from upgraded bands; malformed legacy criteria fall back to uncategorized annotations; rewrite generation uses existing tier-aware quota guard.

## TDD Handoff

Run implementation with:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260708-2033-grading-ux-device-guard-rewrite-score/plan.md --tdd
```

## Open Questions

None.
