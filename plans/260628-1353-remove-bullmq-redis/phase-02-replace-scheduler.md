---
phase: 2
title: "Replace Scheduler"
status: pending
effort: "M"
dependencies: []
---

# Phase 2: Replace Scheduler

## Overview

Replace BullMQ repeatable jobs with `@nestjs/schedule` cron decorators. Logic is identical — only the scheduling mechanism changes.

## Requirements

- Install `@nestjs/schedule`
- Same cron timing as current BullMQ repeatable jobs
- Error handling: catch + log, do not crash the app

## Architecture

Before: `SchedulerModule` → BullMQ `Queue.add(name, {}, { repeat })` → `Processor.process(job)`

After: `SchedulerModule` → `@Cron(expression)` methods calling the same service methods directly

## Files to Modify / Create

- **Delete:** `apps/api/src/queue/queue.module.ts`
- **Rewrite:** `apps/api/src/scheduler/scheduler.module.ts`
- **Rewrite:** `apps/api/src/scheduler/processors/expire-orders.processor.ts` → rename to `apps/api/src/scheduler/expire-orders.scheduler.ts`
- **Rewrite:** `apps/api/src/scheduler/processors/subscription-lifecycle.processor.ts` → rename to `apps/api/src/scheduler/subscription-lifecycle.scheduler.ts`
- **Modify:** `apps/api/src/app.module.ts` — swap `QueueModule` for `ScheduleModule.forRoot()`

## Implementation Steps

1. Install dependency:
   ```bash
   pnpm --filter api add @nestjs/schedule
   ```

2. Rewrite `expire-orders.scheduler.ts`:
   ```ts
   import { Injectable, Inject, Logger } from '@nestjs/common';
   import { Cron, CronExpression } from '@nestjs/schedule';
   import { Db } from 'mongodb';
   import { MONGO_DB } from '../database/database.constants';

   @Injectable()
   export class ExpireOrdersScheduler {
     private readonly logger = new Logger(ExpireOrdersScheduler.name);

     constructor(@Inject(MONGO_DB) private readonly db: Db) {}

     // Every minute
     @Cron('* * * * *')
     async expireOrders(): Promise<void> {
       try {
         const now = new Date();
         const result = await this.db.collection('orders').updateMany(
           { status: 'pending', expiresAt: { $lte: now } },
           { $set: { status: 'expired' } },
         );
         if (result.modifiedCount > 0) {
           this.logger.log(`Expired ${result.modifiedCount} orders`);
         }
       } catch (err) {
         this.logger.error('expireOrders failed', (err as Error).message);
       }
     }
   }
   ```

3. Rewrite `subscription-lifecycle.scheduler.ts`:
   ```ts
   import { Injectable, Logger } from '@nestjs/common';
   import { Cron } from '@nestjs/schedule';
   import { SubscriptionService } from '../subscription/subscription.service';
   import { NotificationService } from '../notification/notification.service';
   import { Db } from 'mongodb';
   import { Inject } from '@nestjs/common';
   import { MONGO_DB } from '../database/database.constants';

   @Injectable()
   export class SubscriptionLifecycleScheduler {
     private readonly logger = new Logger(SubscriptionLifecycleScheduler.name);

     constructor(
       @Inject(MONGO_DB) private readonly db: Db,
       private readonly subscriptionService: SubscriptionService,
       private readonly notificationService: NotificationService,
     ) {}

     // 00:05 daily — check-expiry
     @Cron('5 0 * * *')
     async handleExpiry(): Promise<void> {
       try {
         const count = await this.subscriptionService.downgradeExpired();
         if (count > 0) this.logger.log(`Downgraded ${count} expired subscriptions`);
       } catch (err) {
         this.logger.error('handleExpiry failed', (err as Error).message);
       }
     }

     // 09:00 daily — send-reminders
     @Cron('0 9 * * *')
     async handleReminders(): Promise<void> {
       try {
         const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
         const today = new Date();
         today.setHours(0, 0, 0, 0);

         const expiringSubs = await this.db
           .collection('subscriptions')
           .find({
             status: 'active',
             autoRenew: true,
             endDate: { $gte: new Date(), $lte: threeDaysFromNow },
             lastReminderSent: { $not: { $gte: today } },
           })
           .toArray();

         for (const sub of expiringSubs) {
           await this.notificationService.sendRenewalReminder(sub.userId, sub.endDate);
           await this.db.collection('subscriptions').updateOne(
             { _id: sub._id },
             { $set: { lastReminderSent: new Date() } },
           );
         }
         if (expiringSubs.length > 0) {
           this.logger.log(`Sent ${expiringSubs.length} renewal reminders`);
         }
       } catch (err) {
         this.logger.error('handleReminders failed', (err as Error).message);
       }
     }

     // 00:30 daily — reconcile-tiers
     @Cron('30 0 * * *')
     async handleReconcile(): Promise<void> {
       try {
         const fixed = await this.subscriptionService.reconcileTierMismatch();
         if (fixed > 0) this.logger.log(`Reconciled ${fixed} tier mismatches`);
       } catch (err) {
         this.logger.error('handleReconcile failed', (err as Error).message);
       }
     }
   }
   ```

4. Rewrite `scheduler.module.ts`:
   ```ts
   import { Module } from '@nestjs/common';
   import { SubscriptionModule } from '../subscription/subscription.module';
   import { NotificationModule } from '../notification/notification.module';
   import { ExpireOrdersScheduler } from './expire-orders.scheduler';
   import { SubscriptionLifecycleScheduler } from './subscription-lifecycle.scheduler';

   @Module({
     imports: [SubscriptionModule, NotificationModule],
     providers: [ExpireOrdersScheduler, SubscriptionLifecycleScheduler],
   })
   export class SchedulerModule {}
   ```

5. Update `app.module.ts`:
   - Remove `QueueModule` import
   - Add `ScheduleModule.forRoot()` from `@nestjs/schedule`

## Success Criteria

- [ ] `@nestjs/schedule` installed
- [ ] `expire-orders.scheduler.ts` created with `@Cron('* * * * *')`
- [ ] `subscription-lifecycle.scheduler.ts` created with 3 `@Cron` methods
- [ ] `scheduler.module.ts` no longer imports `QueueModule` or BullMQ
- [ ] `queue/queue.module.ts` deleted
- [ ] Old processor files deleted
- [ ] App boots without Redis

## Risk Assessment

Low. `@nestjs/schedule` is battle-tested, the cron logic is identical to what ran in BullMQ workers. The only behavioral difference: jobs are no longer persisted across restarts. This is fine — all jobs are idempotent (updateMany/downgradeExpired).
