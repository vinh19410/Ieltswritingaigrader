---
phase: 5
title: "BullMQ Schedulers for Expiry and Reminders"
status: pending
priority: P2
effort: "2h"
dependencies: [4]
---

# Phase 5: BullMQ Schedulers for Expiry and Reminders

## Overview

Create BullMQ repeatable jobs for: (1) expiring stale orders past 15min TTL, (2) downgrading expired subscriptions daily, (3) sending renewal reminders 3 days before sub expiry.

## Requirements

- Functional: Orders auto-expire. Subscriptions auto-downgrade on endDate. Users with autoRenew=true get reminded 3 days before expiry via email + in-app flag.
- Non-functional: Crons must be idempotent (safe to run multiple times). No duplicate reminders.

## Architecture

BullMQ is already set up in the project (grading module uses it). Reuse the same Redis connection. Add a `scheduler` module with repeatable jobs.

```
SchedulerModule (OnModuleInit registers jobs)
  ├── expire-orders: every 1 min → mark pending orders past expiresAt as expired
  ├── check-subscriptions: daily 00:05 → downgrade expired subs
  └── send-reminders: daily 09:00 → find subs expiring in 3 days, send notification
```

## Related Code Files

- Create: `apps/api/src/scheduler/scheduler.module.ts`
- Create: `apps/api/src/scheduler/scheduler.service.ts`
- Create: `apps/api/src/scheduler/processors/expire-orders.processor.ts`
- Create: `apps/api/src/scheduler/processors/subscription-lifecycle.processor.ts`
- Modify: `apps/api/src/queue/queue.module.ts` (register new queues — RT-15)
- Modify: `apps/api/src/app.module.ts` (register SchedulerModule)

## Implementation Steps

1. Register new queues in the **existing** `apps/api/src/queue/queue.module.ts` (RT-15) — add `'expire-orders'` and `'subscription-lifecycle'` to the module's queue registration. Export them for SchedulerModule to import.

2. Create `SchedulerModule` importing `QueueModule` (not calling `BullModule.registerQueue` directly — RT-15):
   ```typescript
   @Module({
     imports: [
       QueueModule, // provides registered queues
       SubscriptionModule,
       NotificationModule,
     ],
     providers: [ExpireOrdersProcessor, SubscriptionLifecycleProcessor],
   })
   export class SchedulerModule implements OnModuleInit {
     constructor(
       @InjectQueue('expire-orders') private orderQueue: Queue,
       @InjectQueue('subscription-lifecycle') private subQueue: Queue,
     ) {}
     
     async onModuleInit() {
       // Remove stale repeatable jobs before re-adding
       const existing = await this.orderQueue.getRepeatableJobs();
       for (const job of existing) await this.orderQueue.removeRepeatableByKey(job.key);
       await this.orderQueue.add('expire', {}, { repeat: { every: 60_000 } });
       
       const existingSub = await this.subQueue.getRepeatableJobs();
       for (const job of existingSub) await this.subQueue.removeRepeatableByKey(job.key);
       await this.subQueue.add('check-expiry', {}, { repeat: { pattern: '5 0 * * *' } });
       await this.subQueue.add('send-reminders', {}, { repeat: { pattern: '0 9 * * *' } });
       await this.subQueue.add('reconcile-tiers', {}, { repeat: { pattern: '30 0 * * *' } }); // RT-9
     }
   }
   ```

3. `ExpireOrdersProcessor` (RT-2: use WorkerHost pattern matching codebase):
   ```typescript
   @Processor('expire-orders')
   export class ExpireOrdersProcessor extends WorkerHost {
     async process(job: Job) {
       const now = new Date();
       const result = await this.db.collection('orders').updateMany(
         { status: 'pending', expiresAt: { $lte: now } },
         { $set: { status: 'expired' } }
       );
       if (result.modifiedCount > 0) {
         this.logger.log(`Expired ${result.modifiedCount} orders`);
       }
     }
   }
   ```

4. `SubscriptionLifecycleProcessor` (RT-2: WorkerHost, dispatches by job.name):
   ```typescript
   @Processor('subscription-lifecycle')
   export class SubscriptionLifecycleProcessor extends WorkerHost {
     async process(job: Job) {
       switch (job.name) {
         case 'check-expiry':
           return this.handleExpiry();
         case 'send-reminders':
           return this.handleReminders();
         case 'reconcile-tiers':
           return this.handleReconcile(); // RT-9
       }
     }
     
     private async handleExpiry() {
       const count = await this.subscriptionService.downgradeExpired();
       if (count > 0) this.logger.log(`Downgraded ${count} expired subscriptions`);
     }
     
     private async handleReminders() {
       const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
       const today = new Date();
       
       const expiringSubs = await this.db.collection('subscriptions').find({
         status: 'active',
         autoRenew: true,
         endDate: { $gte: today, $lte: threeDaysFromNow },
         lastReminderSent: { $not: { $gte: today } },
       }).toArray();
       
       for (const sub of expiringSubs) {
         await this.notificationService.sendRenewalReminder(sub.userId, sub.endDate);
         await this.db.collection('subscriptions').updateOne(
           { _id: sub._id },
           { $set: { lastReminderSent: today } }
         );
       }
     }
     
     private async handleReconcile() {
       const fixed = await this.subscriptionService.reconcileTierMismatch();
       if (fixed > 0) this.logger.log(`Reconciled ${fixed} tier mismatches`);
     }
   }
   ```

6. Add `lastReminderSent` field to subscription schema (no migration needed — MongoDB is schemaless).

## Success Criteria

- [ ] Pending orders past 15min get status=expired within 1 minute
- [ ] Expired subscriptions get downgraded + user.tier set to "free" on daily cron
- [ ] Renewal reminders sent only to autoRenew=true users, 3 days before expiry
- [ ] No duplicate reminders (lastReminderSent check)
- [ ] All processors handle empty result sets gracefully
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- BullMQ repeatable jobs survive restarts (stored in Redis). On duplicate registration, BullMQ deduplicates by job name + repeat key.
- If Redis is down, crons won't fire. Orders will pile up past expiry — next run catches all. Subscriptions same. Acceptable for MVP.
