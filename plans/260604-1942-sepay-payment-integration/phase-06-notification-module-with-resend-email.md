---
phase: 6
title: "Notification Module with Resend Email"
status: pending
priority: P2
effort: "2h"
dependencies: [4]
---

# Phase 6: Notification Module with Resend Email

## Overview

Implement email sending via Resend API for payment receipts and renewal reminders. Also set in-app notification flag for renewal banner display.

## Requirements

- Functional: Send receipt email on payment success. Send reminder email 3 days before expiry. Set in-app flag for renewal banner.
- Non-functional: Email failures don't block payment flow (fire-and-forget with retry). Vietnamese language emails.

## Architecture

```
NotificationService
  ├── sendPaymentReceipt(userId, orderDetails)
  ├── sendRenewalReminder(userId, endDate)
  └── setRenewalFlag(userId, show: boolean)

Uses Resend SDK (@resend/node) for email.
In-app flag stored in users collection: { renewalReminderAt: Date | null }
```

## Related Code Files

- Modify: `apps/api/src/notification/notification.module.ts`
- Modify: `apps/api/src/notification/notification.service.ts`
- Create: `apps/api/src/notification/email-templates.ts`
- Modify: `apps/api/package.json` (add `resend` dependency)

## Implementation Steps

1. Install Resend: `pnpm --filter @writebuddy/api add resend`

2. Implement `NotificationService` (RT-10: use Clerk API only, no MongoDB email):
   ```typescript
   @Injectable()
   export class NotificationService {
     private readonly resend: Resend;
     private readonly logger = new Logger(NotificationService.name);
     
     constructor(
       @Inject(MONGO_DB) private readonly db: Db,
       private readonly config: ConfigService,
       private readonly clerkClient: ClerkClient,
     ) {
       this.resend = new Resend(config.get('payment.resend.apiKey'));
     }
     
     private async getUserEmail(clerkId: string): Promise<string | null> {
       try {
         const user = await this.clerkClient.users.getUser(clerkId);
         return user.emailAddresses?.[0]?.emailAddress ?? null;
       } catch {
         return null;
       }
     }
     
     async sendPaymentReceipt(userId: string, order: { amount: number; orderCode: string; tier: string; period: string }) {
       const email = await this.getUserEmail(userId);
       if (!email) return;
       
       await this.resend.emails.send({
         from: this.config.get('payment.resend.fromEmail'),
         to: email,
         subject: `WriteBuddy — Xác nhận thanh toán ${order.orderCode}`,
         html: this.receiptTemplate(order),
       }).catch(err => this.logger.error('Receipt email failed', err));
     }
     
     async sendRenewalReminder(userId: string, endDate: Date) {
       const email = await this.getUserEmail(userId);
       if (!email) return;
       
       // Set in-app flag
       await this.db.collection('users').updateOne(
         { clerkId: userId },
         { $set: { renewalReminderAt: new Date() } },
         { upsert: true }
       );
       
       await this.resend.emails.send({
         from: this.config.get('payment.resend.fromEmail'),
         to: email,
         subject: 'WriteBuddy — Gói Student sắp hết hạn',
         html: this.reminderTemplate(endDate),
       }).catch(err => this.logger.error('Reminder email failed', err));
     }
     
     async clearRenewalFlag(userId: string) {
       await this.db.collection('users').updateOne(
         { clerkId: userId },
         { $unset: { renewalReminderAt: '' } }
       );
     }
   }
   ```

3. Create email templates in `email-templates.ts` (simple HTML strings, Vietnamese copy):
   - Receipt: confirms payment amount, tier, period, endDate
   - Reminder: warns expiry in 3 days, CTA to renew with link to `/plans`

4. Get user email via Clerk Backend API on-demand (users collection doesn't store email):
   ```typescript
   private async getUserEmail(clerkId: string): Promise<string | null> {
     // Use Clerk Backend SDK to fetch user
     const user = await this.clerkClient.users.getUser(clerkId);
     return user.emailAddresses?.[0]?.emailAddress ?? null;
   }
   ```
   Install `@clerk/backend` if not already available. Cache email in local variable per notification batch (don't persist — Clerk is source of truth).

5. Export `NotificationService` from module for use by SubscriptionService and SchedulerModule.

## Success Criteria

- [ ] Receipt email sent after successful payment (non-blocking)
- [ ] Reminder email sent 3 days before expiry
- [ ] `renewalReminderAt` flag set on user doc when reminder sent
- [ ] Email failures logged but don't crash the flow
- [ ] Vietnamese copy in emails
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- User email: fetched from Clerk Backend API on-demand. If Clerk is down, email is skipped (non-blocking). Consider caching email on first fetch for the notification batch.
- Resend free tier: 100 emails/day. Sufficient for MVP scale. Monitor and upgrade if needed.
