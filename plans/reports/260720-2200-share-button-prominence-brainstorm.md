---
type: brainstorm
date: 2026-07-20
---

# Brainstorm: Share CTA prominence on grading results

## Summary

The current Share button is rendered inside `ResultActionsSection` after the full grading grid, so users must scroll to the bottom before discovering it. Add a second, prominent Share CTA in a top action bar while keeping the existing bottom action for post-reading convenience.

## Findings

- `GradingResults` renders the result grid first and `ResultActionsSection` last (`apps/web/src/app/components/GradingResults.tsx`).
- `ResultActionsSection` already owns the reusable Share trigger and New Essay action (`apps/web/src/app/components/grading-results-feedback-sections.tsx`).
- `ShareSubmissionDialog` already handles enable/disable, link display, and copy behavior (`apps/web/src/app/components/share-submission-dialog.tsx`).
- The same `GradingResults` path serves fresh results and saved submission details; `readOnly` is already available for shared read views.
- The change is UI placement only; share API contracts and dialog behavior stay unchanged.

## Evaluated approaches

### A — Top action bar plus existing bottom CTA (approved)

Add a compact action bar at the start of `GradingResults`, with a result heading on the left and a prominent Share button on the right. Keep the current bottom Share + New Essay actions.

**Pros:** visible in the first viewport, preserves the end-of-reading CTA, reuses existing behavior, works for both result entry points.

**Cons:** two Share triggers need synchronized query state and accessible trigger styling.

### B — Move Share into the Overall Band card

Place Share beside the score inside `OverallBandSection`.

**Pros:** immediately adjacent to the primary result.

**Cons:** couples social action to score presentation, makes the score card responsible for submission lifecycle UI, and does not preserve the bottom CTA.

### C — Floating or sticky Share button

Keep a fixed Share CTA visible while scrolling.

**Pros:** maximum discoverability.

**Cons:** can cover feedback content, requires more responsive/scroll behavior, and is excessive for a single action.

## Approved design

- Add a top action bar as the first result-level action area, before the grading cards.
- Desktop: heading left, filled/brand-accent Share button right.
- Mobile/tablet: stack the heading and Share button; button uses full available width.
- Keep the existing bottom Share button as an outline action next to New Essay.
- Render both only when `result.submissionId` exists and the view is not `readOnly`.
- Both triggers open the existing `ShareSubmissionDialog`; no API or URL behavior changes.
- Do not add a floating/sticky control.

## Implementation touchpoints

- `apps/web/src/app/components/GradingResults.tsx`: render the new top action bar and pass the existing submission ID.
- `apps/web/src/app/components/grading-results-feedback-sections.tsx`: optionally extract a trigger-only style prop or small reusable action wrapper so top and bottom variants stay consistent.
- `apps/web/src/app/components/share-submission-dialog.tsx`: preserve dialog behavior; review generated IDs if two dialog instances can be mounted at once.
- Existing `/results`, saved submission detail, and shared read-only paths: verify visibility rules.

## Acceptance criteria

- Share is visible without scrolling on `/results` when a submission ID exists.
- Share is visible without scrolling on saved submission detail.
- The top CTA is visually more prominent than the bottom outline CTA.
- Both CTAs open the same enable/disable and copy-link dialog.
- Toggling or copying from either CTA reflects the same current share state.
- No Share CTA appears on read-only shared pages or unsaved results without a submission ID.
- New Essay behavior and existing bottom action remain unchanged.
- Mobile/tablet layout does not overflow or obscure the score cards.

## Risks and mitigations

- **Duplicate dialog state:** use the shared TanStack Query key and make dialog IDs instance-safe if both triggers are mounted.
- **Visual competition with score:** keep the top CTA compact and use the brand accent without adding a large promotional banner.
- **Responsive crowding:** stack actions below the heading at smaller widths.

## Next steps

Create a small UI implementation plan covering the top action bar, trigger variants, instance-safe dialog IDs, and focused responsive validation.

## Unresolved questions

None. The user approved the top action bar plus existing bottom CTA design.
