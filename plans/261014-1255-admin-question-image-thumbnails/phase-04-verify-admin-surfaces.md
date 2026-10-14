---
phase: 4
title: "Verify in browser + test suites"
status: completed
priority: P2
effort: "0.5h"
dependencies: [1, 2, 3]
---

# Phase 4: Verify in browser + test suites

## Goal
All three admin surfaces show the image correctly in a running app, and the full check suite passes.

## Files to Create / Modify
- None (verification only; fixes go back to the owning phase's files).

## Tasks & Steps
1. Run `pnpm test` and `pnpm run typecheck`; `pnpm run check` (turbo build + typecheck).
2. With `pnpm run dev` and an admin session:
   - `/admin/questions`: thumbnails render, lazy-load (Network shows only on-screen images), click opens zoom dialog, checkbox/row actions unaffected; desktop and ~375px width (table scrolls horizontally, no layout break).
   - `/admin/questions/<id>`: preview zoom works; fallback link works when the image is blocked.
   - `/admin/users/<userId>/submissions/<id>` for an essay with `questionId` (submit one Task 1 essay on dev if none exist): image appears in the question card.
3. Capture before/after screenshots into `plans/261014-1255-admin-question-image-thumbnails/` evidence for the PR.

## Verification
- `pnpm test && pnpm run typecheck && pnpm run check`
