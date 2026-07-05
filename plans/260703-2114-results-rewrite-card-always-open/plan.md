---
title: "Results rewrite card always open"
description: "Simplify the generated rewrite result card by removing its collapsible label, moving the title into the card, and always showing the rewrite content."
status: pending
priority: P2
branch: "feat/grading-results-custom-image-and-cleanup"
tags: [frontend, ux, grading-results]
blockedBy:
  - 260704-2029-auto-lazy-improved-essay-collocations
blocks: []
created: "2026-07-03T14:14:46.504Z"
createdBy: "ck:plan"
source: skill
---

# Results rewrite card always open

## Overview

Fast-mode UI cleanup for the `/results` rewrite section. Current code in `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` renders **Bài viết cải thiện** outside the card, then shows a collapsible trigger label **Xem bài viết đã được cải thiện một band** before revealing the rewrite. Change that section so the title is inside the card and generated rewrite text is always visible once available.

Scope is frontend-only. No API, contract, persistence, or i18n behavior change.

## Requested UI Change

- Remove visible label: `Xem bài viết đã được cải thiện một band`.
- Move title `Bài viết cải thiện` into the card header.
- Remove close/open interaction for the generated rewrite state.
- Keep existing generate button, loading state, error state, and explanatory helper text before a rewrite exists.

## Current Facts

- Target component: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`.
- Current generated state uses Radix `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent`, a `ChevronDown` icon, and local `open` state.
- `GradingResults.tsx` renders the section full-width with `xl:col-span-2`.
- `GradingFullEssayRewriteSection` is the only production component that owns this exact label and generated rewrite card behavior.

## Related Plans / Overlaps

| Plan | Relationship | Handling |
| --- | --- | --- |
| `260702-1025-enrich-grading-vocabulary-rewrite-feedback` | Original completed plan added the on-demand rewrite section and chose collapsible display for long rewrites. | User request on 2026-07-03 intentionally supersedes collapsible behavior for this card. |
| `260628-1940-grading-results-section-grid-redesign` | Result layout plan is in-progress, 2/3 phases complete, and touches shared results layout. | Related, not blocking. This plan edits only the rewrite section internals and should not require GradingResults layout changes. |
| `260704-2029-auto-lazy-improved-essay-collocations` | New plan replaces the rewrite section with auto lazy generation plus collocation highlighting. | Block this small pending cleanup until the newer section replacement is reviewed; it may become obsolete. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement Rewrite Card UI](./phase-01-implement-rewrite-card-ui.md) | Pending |
| 2 | [Verify Result Rewrite Section](./phase-02-verify-result-rewrite-section.md) | Pending |

## Dependencies

- Existing shadcn-style card primitives in `apps/web/src/app/components/ui/card.tsx`.
- Existing rewrite endpoint helper `generateFullEssayRewrite(submissionId)` in `apps/web/src/app/api-client.ts`.
- Verification command: `pnpm --filter @writebuddy/web typecheck`.

## Acceptance Criteria

- The results rewrite card no longer displays `Xem bài viết đã được cải thiện một band`.
- `Bài viết cải thiện` appears inside the rewrite card, not as a separate title above the card.
- Generated rewrite text is visible by default and cannot be collapsed.
- The generate flow still works when `fullEssayRewrite` is absent.
- No unused imports or unused state remain after removing collapsible behavior.
- `pnpm --filter @writebuddy/web typecheck` passes.

## Out Of Scope

- Changing rewrite generation API, quota, auth, or persistence.
- Redesigning surrounding `GradingResults` grid.
- Adding new result sections or new dependencies.
- Updating docs; this is a small user-visible UI cleanup with no setup, architecture, command, or public contract impact.

## Open Questions

None.
