---
title: "Phase 4: Placement visibility version badge"
status: todo
---

# Phase 4: Placement visibility version badge

## Overview

Mount the feedback FAB in authenticated product shell and fullscreen layout with route-aware visibility: show on normal app + standard submit/result fullscreen; hide on active Full Test session. Relocate version badge away from bottom-right. Add pure visibility tests. Light docs review.

## Requirements

- [x] Mount FAB in `apps/web/src/app/app-shell.tsx` (authenticated product shell)
- [x] Mount FAB in `apps/web/src/routes/_fullscreen.tsx` with visibility rules
- [x] Hide only when `pathname === "/full-test"` (exact active session route) AND Full Test questions are loaded — same signal as `hideBack` in `_fullscreen.tsx`. Do **not** hide on `/full-test/results`.
- [x] Prefer pure helper `shouldShowGlobalFeedbackFab({ pathname, hasFullTestQuestions })` with unit tests
- [x] Do not show on public landing/auth routes (already outside shells)
- [x] Move `VersionBadge` from bottom-right to bottom-left (or non-colliding shell area)
- [x] Docs: update `docs/codebase-summary.md` / `docs/system-architecture.md` only if API surface deserves mention; otherwise note N/A in report

## Related Code Files

- Modify: `apps/web/src/app/app-shell.tsx`
- Modify: `apps/web/src/routes/_fullscreen.tsx`
- Modify: `apps/web/src/app/components/version-badge.tsx`
- Create/Modify: `apps/web/src/app/feedback-visibility.ts` (+ test under `apps/web/test/`)
- Optional docs: `docs/codebase-summary.md`, `docs/system-architecture.md`

## Implementation Steps

1. TDD: write `shouldShowGlobalFeedbackFab` tests — true for `/questions`, `/submit/...`, `/results/...`; false for `/full-test` when session active; true for `/full-test` only if not in active session (if that state exists).
2. Wire helper into `_fullscreen.tsx` and always-show in `app-shell` (shell is authenticated product only).
3. Relocate version badge: `bottom-2 left-3` (or similar), keep non-interactive low contrast.
4. Manual sanity checklist (document in phase report): open submit with draft text → open FAB → close → draft intact; Full Test active → no FAB.
5. Run web tests + typecheck.
6. Docs impact review (minimal).

## Todo

- [x] Visibility helper + tests
- [x] Shell + fullscreen mount
- [x] Version badge relocation
- [x] Docs review note
- [x] Final verification suite for touched packages

## Success Criteria

- [x] Acceptance criteria from plan.md all checkable
- [x] Full Test bottom-right Submit All unobstructed
- [x] Version badge not under FAB
- [x] Focused tests green

## Risk Assessment

- **False hide/show:** unit-test the visibility helper thoroughly; reuse existing Full Test store signal from `_fullscreen.tsx`.
- **Double mount:** only one FAB instance per layout tree (shell OR fullscreen, not both for same view — routes are exclusive layouts).
- **Grading overlay:** if FAB sits under overlay visually, OK; if click-through issues arise, hide when grading-in-progress overlay is open only if an existing global signal is available without invasive refactor — YAGNI unless easy.
