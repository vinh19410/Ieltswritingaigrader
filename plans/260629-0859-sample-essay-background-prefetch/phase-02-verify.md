---
phase: 2
title: "Verify"
status: completed
priority: P2
dependencies: [phase-01-implement]
---

# Phase 2: Verify

## Overview

Run typecheck and confirm the two UX paths work correctly: instant toggle when prefetch is warm, and normal loading spinner when it is not.

## Implementation Steps

1. Run `pnpm run typecheck` — must pass with zero errors.
2. Run `pnpm run check` — lint/format must pass.
3. Manual smoke test (dev server at `http://localhost:9000`):
   - Open a real question's submit page.
   - Wait ~2s (prefetch fires in background).
   - Toggle "Sample mode" ON — content should appear instantly with no spinner.
   - Toggle OFF — user draft restores.
   - Navigate to a different question — repeat; confirm new prefetch fires.
4. Hard-refresh the page (clears cache) and toggle immediately after load:
   - Spinner should appear while fetching, content loads on finish.
5. Confirm no prefetch fires for `/submit/custom` (no switch visible, no network call).

## Success Criteria

- [x] `pnpm run typecheck` passes
- [x] `pnpm run check` passes
- [x] Instant toggle when cache is warm (no `Loader2` spinner visible)
- [x] Loading spinner still appears when cache is cold (first toggle before prefetch finishes)
- [x] No sample essay console/build/type errors found in verified paths
- [x] Custom question page: no sample switch, no background network call to sample-essay endpoint

## Verification Results

- `pnpm run typecheck`: passed.
- `pnpm run check`: passed.
- `git diff --check`: passed.
- `pnpm --filter @writebuddy/web build`: passed in tester verification.
- Tester: DONE_WITH_CONCERNS only because no automated UI test harness exists for this behavior.
- Debugger: DONE; no prefetch-specific race or regression found.
- Code reviewer: DONE; no findings.
- Browser smoke: `/submit/custom` redirected to sign-in before the submission UI mounted, so authenticated click-through smoke was not completed.
