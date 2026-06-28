---
phase: 4
title: "Subscription Module Activation and Lifecycle"
status: pending
priority: P1
effort: "3h"
dependencies: [3]
---

# Phase 4: Subscription Module Activation and Lifecycle

## Overview

Implement subscription activation (triggered after successful payment), tier sync to users collection, cancellation, renewal, and status queries. This is the core business logic that bridges payment → user tier.

## Requirements

- Functional: Payment completed → subscription created/extended → user.tier updated. User can view subscription, toggle auto-renew, cancel. Cancelled sub stays active until endDate then downgrades.
- Non-functional: Atomic tier update (no partial state). Support extending existing sub (renew before expiry adds time).

## Architecture

```
Order completed (called from webhook handler)
  → SubscriptionService.activate(userId, tier, period)
    → Upsert subscription (create or extend endDate)
    → Update users.tier = "student"
    → Return subscription details

User actions:
  GET /subscription → current sub status
  PATCH /subscription { autoRenew: boolean } → toggle
  POST /subscription/cancel → sets status=cancelled, keeps until endDate
```

## Related Code Files

- Modify: `apps/api/src/subscription/subscription.service.ts`
- Modify: `apps/api/src/subscription/subscription.controller.ts`
- Modify: `apps/api/src/payment/payment.service.ts` (call subscription.activate after order completion)
- Modify: `packages/contracts/src/subscription-contracts.ts` (add endpoint types)

## Implementation Steps

1. Implement `SubscriptionService.activate()` (RT-9: reconciliation, RT-13: upsert):
   ```typescript
   async activate(userId: string, tier: TierId, period: OrderPeriod) {
     const subs = this.db.collection('subscriptions');
     const users = this.db.collection('users');
     const now = new Date();
     
     const periodDays = period === 'yearly' ? 365 : 30;
     
     // Check existing active subscription
     const existing = await subs.findOne({ userId, status: 'active' });
     
     let startDate: Date;
     let endDate: Date;
     
     if (existing && existing.endDate > now) {
       // Extend from current endDate
       startDate = existing.startDate;
       endDate = new Date(existing.endDate.getTime() + periodDays * 24 * 60 * 60 * 1000);
     } else {
       // New subscription
       startDate = now;
       endDate = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
     }
     
     await subs.updateOne(
       { userId },
       {
         $set: { tier, period, startDate, endDate, status: 'active', autoRenew: true, updatedAt: now },
         $setOnInsert: { userId, createdAt: now },
       },
       { upsert: true }
     );
     
     // RT-13: Use upsert to handle case where user doc doesn't exist
     await users.updateOne(
       { clerkId: userId },
       { $set: { tier } },
       { upsert: true }
     );
     
     return { tier, period, startDate, endDate, autoRenew: true, status: 'active' };
   }
   ```

2. Implement `getSubscription(userId)`:
   ```typescript
   async getSubscription(userId: string): Promise<SubscriptionResponse | null> {
     const sub = await this.db.collection('subscriptions').findOne({ userId });
     if (!sub) return null;
     return {
       tier: sub.tier,
       period: sub.period,
       startDate: sub.startDate.toISOString(),
       endDate: sub.endDate.toISOString(),
       autoRenew: sub.autoRenew,
       status: sub.status,
     };
   }
   ```

3. Implement `toggleAutoRenew(userId, autoRenew)`:
   ```typescript
   async toggleAutoRenew(userId: string, autoRenew: boolean) {
     await this.db.collection('subscriptions').updateOne(
       { userId, status: 'active' },
       { $set: { autoRenew, updatedAt: new Date() } }
     );
   }
   ```

4. Implement `cancel(userId)`:
   ```typescript
   async cancel(userId: string) {
     await this.db.collection('subscriptions').updateOne(
       { userId, status: 'active' },
       { $set: { status: 'cancelled', autoRenew: false, updatedAt: new Date() } }
     );
     // Note: user keeps tier until endDate. Cron handles downgrade.
   }
   ```

5. Implement `downgradeExpired()` (called by cron in Phase 5) — uses bulkWrite for scale:
   ```typescript
   async downgradeExpired(): Promise<number> {
     const now = new Date();
     const subs = this.db.collection('subscriptions');
     const users = this.db.collection('users');
     
     // Find expired subs (batch limited)
     const expired = await subs.find({
       status: { $in: ['active', 'cancelled'] },
       endDate: { $lte: now },
     }).limit(500).toArray();
     
     if (expired.length === 0) return 0;
     
     // Bulk update subscriptions
     await subs.updateMany(
       { _id: { $in: expired.map(s => s._id) } },
       { $set: { status: 'expired' } }
     );
     
     // Bulk downgrade users
     const userIds = expired.map(s => s.userId);
     await users.updateMany(
       { clerkId: { $in: userIds } },
       { $set: { tier: 'free' } }
     );
     
     return expired.length;
   }
   
   // RT-9: Reconciliation method — run on startup and daily
   async reconcileTierMismatch(): Promise<number> {
     const activeSubs = await this.db.collection('subscriptions')
       .find({ status: 'active', endDate: { $gt: new Date() } })
       .toArray();
     
     let fixed = 0;
     for (const sub of activeSubs) {
       const user = await this.db.collection('users').findOne({ clerkId: sub.userId });
       if (user && user.tier !== sub.tier) {
         await this.db.collection('users').updateOne(
           { clerkId: sub.userId },
           { $set: { tier: sub.tier } }
         );
         fixed++;
       }
     }
     return fixed;
   }
   ```

6. Implement `getTransactionHistory(userId)`:
   ```typescript
   async getTransactionHistory(userId: string): Promise<TransactionResponse[]> {
     const txns = await this.db.collection('transactions')
       .find({ userId })
       .sort({ transactionDate: -1 })
       .limit(50)
       .toArray();
     
     return txns.map(t => ({
       id: t._id.toHexString(),
       amount: t.amount,
       orderCode: t.orderCode,
       transactionDate: t.transactionDate.toISOString(),
       bankGateway: t.bankGateway,
     }));
   }
   ```

7. Wire `subscription.activate()` call in `payment.service.ts` webhook handler (after order marked completed).

8. Create controller endpoints:
   ```typescript
   @UseGuards(AuthGuard)
   @Controller('subscription')
   export class SubscriptionController {
     @Get()
     async getSubscription(@UserId() userId: string) { ... }
     
     @Patch()
     async toggleAutoRenew(@UserId() userId: string, @Body() body: { autoRenew: boolean }) { ... }
     
     @Post('cancel')
     async cancel(@UserId() userId: string) { ... }
     
     @Get('transactions')
     async getTransactions(@UserId() userId: string) { ... }
   }
   ```

## Success Criteria

- [ ] Payment completion → subscription activated → user.tier = "student"
- [ ] Renewal before expiry extends endDate (doesn't reset startDate)
- [ ] Cancel sets status=cancelled but tier remains until endDate
- [ ] `downgradeExpired()` transitions to expired + tier=free
- [ ] Toggle autoRenew persists correctly
- [ ] Transaction history returns ordered by date desc
- [ ] All endpoints auth-guarded
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Race condition on concurrent `activate()` calls: `updateOne` with upsert is atomic in MongoDB. Second call would just extend endDate further (acceptable).
- RT-9: Non-atomic dual write (sub + user.tier) — mitigated by `reconcileTierMismatch()` running on startup and daily cron. If crash between writes, next reconciliation fixes it within 24h max.
- RT-13: `upsert: true` on user doc ensures first-time payers without prior user doc get their tier set correctly.
