---
phase: 1
title: "Backend bypass"
status: done
priority: P1
dependencies: []
---

# Phase 1: Backend bypass

## Overview

Add `PAYWALL_DISABLED` env var check at the top of `TierAwareQuotaGuard.canActivate`. When `true`, bypass both `QuotaGuard` and `ThrottleGuard` and return immediately. Zero changes to `QuotaService`, `SubscriptionService`, or any DB logic.

## Requirements

- Functional: When `PAYWALL_DISABLED=true`, all authenticated users can submit without limit
- Non-functional: No extra DB reads; no performance regression for the normal path

## Related Code Files

- Modify: `apps/api/src/throttle/tier-aware-quota.guard.ts`
- Read: `apps/api/src/quota/quota.guard.ts` (no change needed — context only)
- Read: `apps/api/src/quota/quota.constants.ts` (no change needed)

## Implementation Steps

1. Open `apps/api/src/throttle/tier-aware-quota.guard.ts`
2. At the top of `canActivate`, before the `findOne` DB call, add:
   ```ts
   if (process.env.PAYWALL_DISABLED === 'true') {
     (request as any).throttleMode = 'instant';
     return true;
   }
   ```
3. Verify the file still compiles: `pnpm --filter api typecheck` (or `pnpm --filter api build`)
4. Set env var in Render (or `.env.local` for local testing): `PAYWALL_DISABLED=true`

## Success Criteria

- [ ] `TierAwareQuotaGuard` returns `true` without DB call when `PAYWALL_DISABLED=true`
- [ ] Normal paywall path is unchanged when env var is absent/false
- [ ] TypeScript compiles without errors
- [ ] `POST /grading/submit` returns 200 for a free-tier user when flag is set

## Risk Assessment

- **Risk:** env var typo (`PAYWALL_DISABLED=True` vs `true`) silently keeps paywall on
  - **Mitigation:** use strict `=== 'true'` comparison (already planned); document exact casing in deployment runbook comment
- **Risk:** flag left on permanently
  - **Mitigation:** add a `TODO: remove before re-enabling paywall` comment next to the guard bypass so it's visible in code review
