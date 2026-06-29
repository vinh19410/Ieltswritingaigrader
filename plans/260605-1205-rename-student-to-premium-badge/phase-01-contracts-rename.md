---
phase: 1
title: "Contracts Rename"
status: pending
priority: P1
effort: "15min"
dependencies: []
---

# Phase 1: Contracts Rename

## Overview

Rename tier ID from `'student'` to `'premium'` in the shared contracts package. Foundation phase — API and Web both import from here. Must run `build` (not just `--noEmit`) to regenerate `dist/` so downstream packages get updated types.

## Related Code Files

- Modify: `packages/contracts/src/pricing-tiers.ts`
- Modify: `packages/contracts/src/payment-contracts.ts`
- Modify: `packages/contracts/src/subscription-contracts.ts` (verify, likely no change)
- Verify: `packages/contracts/src/index.ts` (exports)

## Implementation Steps

1. In `packages/contracts/src/pricing-tiers.ts`:
   - Rename object key `student` → `premium`
   - Update `id: 'student'` → `id: 'premium'`
   - Update `name: 'Student'` → `name: 'Premium'`
   - Update Pro tier feature: `'Tất cả tính năng Student'` → `'Tất cả tính năng Premium'`
   - `TierId` auto-derives via `keyof typeof PRICING_TIERS` — becomes `'free' | 'premium' | 'pro'`

2. In `packages/contracts/src/payment-contracts.ts`:
   - Change `CreateOrderRequest.tier` type from `'student'` to `'premium'`

3. Verify `packages/contracts/src/subscription-contracts.ts`:
   - `SubscriptionResponse.tier` is `string` — no literal change needed

4. **Build contracts (not --noEmit)** to regenerate `dist/` so downstream packages get updated types:
   ```bash
   pnpm --filter=@writebuddy/contracts build
   ```
   <!-- Run actual build here, not --noEmit. dist/ must be fresh before Phase 2/3 import contracts. -->

## Success Criteria

- [ ] `PRICING_TIERS.premium` exists with correct pricing (59K/month, 499K/year)
- [ ] `TierId` = `'free' | 'premium' | 'pro'`
- [ ] `CreateOrderRequest.tier` = `'premium'`
- [ ] `packages/contracts/dist/` regenerated — `dist/pricing-tiers.d.ts` contains `"premium"` not `"student"`
- [ ] Contracts package builds without errors
