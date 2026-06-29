---
phase: 3
title: "Full Test quota check bypass"
status: pending
priority: P1
dependencies: [2]
---

# Phase 3: Full Test quota check bypass

## Overview

`full-test-setup.tsx` checks `remaining < 2` against the `/quota` API response and
blocks the Full Test UI before the backend is ever reached. Phase 2 missed this
component. Fix: use the existing `usePaywallDisabled()` hook to skip the guard.

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-setup.tsx`

## Implementation Steps

1. Import `usePaywallDisabled` in `full-test-setup.tsx`
2. Call the hook inside `FullTestSetup` after existing hooks
3. Gate the `remaining < 2` alert block:
   ```tsx
   if (!paywallDisabled && quotaQuery.data && quotaQuery.data.remaining < 2) {
     return <quota warning>;
   }
   ```
4. Run typecheck: `pnpm --filter web typecheck`

## Success Criteria

- [ ] Full Test setup renders normally when `VITE_PAYWALL_DISABLED=true` regardless of remaining quota
- [ ] Quota warning still shows when flag is absent/false and remaining < 2
- [ ] TypeScript compiles without errors
