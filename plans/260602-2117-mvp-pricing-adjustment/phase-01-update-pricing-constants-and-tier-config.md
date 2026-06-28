---
phase: 1
title: "Update pricing constants and tier config"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Update pricing constants and tier config

## Overview

Change the free daily grading limit from 10 to 3 and create a shared pricing/tier configuration that both API and web can reference.

## Requirements

- Functional: Free tier limited to 3 gradings/day. Tier definitions centralized.
- Non-functional: Env var override preserved for testing flexibility.

## Related Code Files

- Modify: `apps/api/src/quota/quota.constants.ts`
- Create: `packages/contracts/src/pricing-tiers.ts`

## Implementation Steps

1. Update `apps/api/src/quota/quota.constants.ts`:
   ```ts
   export const FREE_DAILY_GRADING_LIMIT = parseInt(
     process.env.DAILY_GRADING_LIMIT ?? '3',
     10,
   );
   ```

2. Create `packages/contracts/src/pricing-tiers.ts` with shared tier config:
   ```ts
   export const PRICING_TIERS = {
     free: {
       id: 'free',
       name: 'Miễn phí',
       price: 0,
       currency: 'VND',
       period: null,
       dailyGradingLimit: 3,
       features: [
         'Band score 4 tiêu chí',
         '3 lần chấm/ngày',
         'Bài tập luyện viết cơ bản',
       ],
     },
     student: {
       id: 'student',
       name: 'Student',
       price: 59000,
       currency: 'VND',
       period: 'month',
       annualPrice: 499000,
       dailyGradingLimit: null, // unlimited
       features: [
         'Chấm bài không giới hạn',
         'Feedback chi tiết',
         'Bài tập luyện viết đầy đủ',
         'Writing guides',
         'Lịch sử bài viết (sắp ra mắt)',
       ],
     },
     pro: {
       id: 'pro',
       name: 'Pro',
       price: 119000,
       currency: 'VND',
       period: 'month',
       dailyGradingLimit: null,
       available: false, // not yet launched
       features: [
         'Tất cả tính năng Student',
         'Giải thích lỗi bằng tiếng Việt',
         'Phân tích chi tiết nâng cao',
         'Theo dõi tiến độ',
       ],
     },
   } as const;

   export type TierId = keyof typeof PRICING_TIERS;
   ```

3. Export from `packages/contracts/src/index.ts`.

## Success Criteria

- [ ] `FREE_DAILY_GRADING_LIMIT` defaults to 3
- [ ] `PRICING_TIERS` exported from contracts package
- [ ] Typecheck passes (`pnpm run typecheck`)
