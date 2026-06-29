---
phase: 3
title: "SePay Webhook Handler and SSE Real-time Stream"
status: pending
priority: P1
effort: "4h"
dependencies: [2]
---

# Phase 3: SePay Webhook Handler and SSE Real-time Stream

## Overview

Implement the SePay webhook endpoint that receives payment confirmations, matches them to orders, and pushes real-time updates to the frontend via Server-Sent Events (SSE) through Redis pub/sub.

## Requirements

- Functional: Webhook receives SePay POST, authenticates via API key, matches `content` to `orderCode`, marks order completed, publishes Redis event. SSE endpoint streams order status changes to connected clients.
- Non-functional: Idempotent (same webhook delivered twice doesn't double-activate). Respond within 30s. IP whitelist optional (defense in depth).

## Architecture

```
SePay POST /payment/webhook/sepay
  → Verify Apikey header
  → Extract content field → normalize → match orderCode
  → If matched & order pending:
    → Update order status = completed
    → Insert transaction record
    → Publish Redis event: `order:completed:{orderId}`
  → Return { success: true }

GET /payment/orders/:id/stream (SSE)
  → Auth check (order belongs to user)
  → Subscribe to Redis channel `order:{orderId}`
  → On message → push SSE event
  → On order complete/expire → close stream
```

## Related Code Files

- Modify: `apps/api/src/payment/payment.controller.ts` (add webhook + SSE endpoints)
- Modify: `apps/api/src/payment/payment.service.ts` (webhook processing logic)
- Create: `apps/api/src/payment/payment-event.service.ts` (Redis pub/sub for SSE)
- Create: `apps/api/src/payment/dto/sepay-webhook.dto.ts`

## Implementation Steps

1. Create `dto/sepay-webhook.dto.ts`:
   ```typescript
   export interface SepayWebhookPayload {
     id: number;              // SePay transaction ID (unique)
     gateway: string;         // Bank name
     transactionDate: string; // "2024-07-02 11:08:33"
     accountNumber: string;
     code: string;            // SePay reference code
     content: string;         // Transfer description (contains our orderCode)
     transferType: 'in' | 'out';
     transferAmount: number;
     referenceCode: string;
     description: string;
     accumulated: number;
   }
   ```

2. Implement webhook handler in `PaymentService` (RT-3: timing-safe compare, RT-4: insert-first dedup, RT-6: Zod validation):
   ```typescript
   async handleWebhook(payload: SepayWebhookPayload): Promise<{ success: boolean }> {
     // Only process incoming transfers
     if (payload.transferType !== 'in') return { success: true };
     
     // RT-4: Insert transaction FIRST (unique index catches dupes)
     const txns = this.db.collection('transactions');
     try {
       await txns.insertOne({
         sepayId: payload.id,
         amount: payload.transferAmount,
         bankGateway: payload.gateway,
         referenceCode: payload.referenceCode,
         transactionDate: new Date(payload.transactionDate),
         createdAt: new Date(),
         // orderId, userId filled after match
       });
     } catch (err) {
       if (err.code === 11000) return { success: true }; // duplicate — idempotent
       throw err;
     }
     
     // Match orderCode from content
     const orderCode = this.extractOrderCode(payload.content);
     if (!orderCode) return { success: true }; // unrelated transfer
     
     const orders = this.db.collection('orders');
     const order = await orders.findOneAndUpdate(
       { orderCode, status: 'pending', amount: { $lte: payload.transferAmount } },
       { $set: { status: 'completed', completedAt: new Date() } },
       { returnDocument: 'after' }
     );
     
     if (!order) return { success: true }; // no matching pending order
     
     // Update transaction with order reference
     await txns.updateOne(
       { sepayId: payload.id },
       { $set: { userId: order.userId, orderId: order._id, orderCode } }
     );
     
     // Activate subscription
     await this.subscriptionService.activate(order.userId, order.tier, order.period);
     
     // Publish event for SSE
     await this.eventService.publishOrderCompleted(order._id.toHexString(), order.userId);
     
     return { success: true };
   }
   ```

3. Implement `extractOrderCode()` — normalize content and find `WB` + 8 chars:
   ```typescript
   private extractOrderCode(content: string): string | null {
     const normalized = content.toUpperCase().replace(/[^A-Z0-9]/g, '');
     const match = normalized.match(/WB[A-Z0-9]{8}/);
     return match ? match[0] : null;
   }
   ```

4. Create `PaymentEventService` for Redis pub/sub (RT-7: add timeout, RT-8: re-check after subscribe):
   ```typescript
   @Injectable()
   export class PaymentEventService {
     private readonly redis: Redis;
     
     constructor(private readonly configService: ConfigService) {
       this.redis = new Redis(configService.get('REDIS_URL'));
     }
     
     async publishOrderCompleted(orderId: string, userId: string) {
       await this.redis.publish(`order:${orderId}`, JSON.stringify({
         event: 'payment_confirmed',
         orderId,
         userId,
       }));
     }
     
     subscribe(orderId: string, checkStatus: () => Promise<string>): Observable<MessageEvent> {
       return new Observable(subscriber => {
         const sub = this.redis.duplicate();
         let closed = false;
         
         const cleanup = () => {
           if (closed) return;
           closed = true;
           sub.unsubscribe();
           sub.disconnect();
         };
         
         sub.subscribe(`order:${orderId}`);
         sub.on('message', (channel, message) => {
           subscriber.next({ data: message } as MessageEvent);
           subscriber.complete();
           cleanup();
         });
         
         // RT-7: Auto-close after order TTL + buffer (16 min)
         const timeout = setTimeout(() => {
           subscriber.next({ data: JSON.stringify({ event: 'timeout' }) } as MessageEvent);
           subscriber.complete();
           cleanup();
         }, 16 * 60 * 1000);
         
         // RT-8: Re-check DB status after subscribing (close race window)
         checkStatus().then(status => {
           if (status !== 'pending') {
             subscriber.next({ data: JSON.stringify({ event: status }) } as MessageEvent);
             subscriber.complete();
             cleanup();
           }
         });
         
         // Heartbeat every 30s to detect dead connections
         const heartbeat = setInterval(() => {
           subscriber.next({ data: '' } as MessageEvent);
         }, 30_000);
         
         return () => { clearTimeout(timeout); clearInterval(heartbeat); cleanup(); };
       });
     }
   }
   ```

5. Add SSE endpoint in controller:
   ```typescript
   @UseGuards(AuthGuard)
   @Sse('orders/:id/stream')
   async streamOrderStatus(@UserId() userId: string, @Param('id') id: string): Promise<Observable<MessageEvent>> {
     // Verify order belongs to user
     const order = await this.paymentService.getOrder(userId, id);
     if (!order) throw new NotFoundException();
     if (order.status !== 'pending') {
       return of({ data: JSON.stringify({ event: order.status }) } as MessageEvent);
     }
     return this.eventService.subscribe(id);
   }
   ```

6. Add webhook endpoint (RT-3: timing-safe, RT-5: skip throttle, RT-6: Zod validate):
   ```typescript
   @SkipThrottle() // RT-5: SePay retries must not be rate-limited
   @Post('webhook/sepay')
   async handleSepayWebhook(
     @Headers('authorization') auth: string,
     @Body() body: unknown,
   ) {
     // RT-3: Timing-safe comparison
     const expected = Buffer.from(`Apikey ${this.config.sepay.webhookKey}`);
     const received = Buffer.from(auth ?? '');
     if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
       throw new UnauthorizedException();
     }
     
     // RT-6: Validate with Zod (project pattern)
     const result = sepayWebhookSchema.safeParse(body);
     if (!result.success) throw new BadRequestException('Invalid payload');
     
     return this.paymentService.handleWebhook(result.data);
   }
   ```

7. Create `sepay-webhook.schema.ts` with Zod (matching project pattern from grading controller):
   ```typescript
   import { z } from 'zod';
   export const sepayWebhookSchema = z.object({
     id: z.number(),
     gateway: z.string(),
     transactionDate: z.string(),
     accountNumber: z.string(),
     content: z.string(),
     transferType: z.enum(['in', 'out']),
     transferAmount: z.number().positive(),
     referenceCode: z.string(),
     description: z.string().optional(),
   });
   export type SepayWebhookPayload = z.infer<typeof sepayWebhookSchema>;
   ```

## Success Criteria

- [ ] Webhook endpoint accepts SePay payload and returns `{ success: true }`
- [ ] Invalid API key returns 401
- [ ] Duplicate webhook (same sepayId) is idempotent — no double processing
- [ ] Order status transitions: pending → completed only (not expired → completed)
- [ ] Amount validation: transferAmount >= order.amount
- [ ] Redis publishes event on successful order completion
- [ ] SSE endpoint streams event to connected client
- [ ] SSE auto-closes after payment_confirmed event
- [ ] Unrelated bank transfers (no matching orderCode) are silently ignored
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Content normalization must handle bank-specific formatting (some banks uppercase, some add spaces). The regex extraction (`WB[A-Z0-9]{8}`) handles this by stripping non-alphanumeric chars first.
- Redis subscriber leak: ensure disconnect on SSE close/timeout. Use Observable teardown logic.
- Webhook timeout: SePay expects response within 30s. Our handler is fast (2 DB ops + 1 Redis pub). No concern.
