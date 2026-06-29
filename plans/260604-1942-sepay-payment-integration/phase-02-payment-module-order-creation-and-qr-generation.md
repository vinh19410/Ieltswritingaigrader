---
phase: 2
title: "Payment Module Order Creation and QR Generation"
status: pending
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Payment Module Order Creation and QR Generation

## Overview

Implement `POST /payment/orders` endpoint that creates a payment order, generates a unique order code, builds SePay QR URL, and returns checkout data to frontend.

## Requirements

- Functional: Authenticated user creates order → gets QR URL + order details. Only one pending order per user at a time. Order expires after 15 minutes.
- Non-functional: Order code must be unique, alphanumeric, easy to match in bank transfers.

## Architecture

```
POST /payment/orders { tier: "student", period: "monthly"|"yearly" }
  → Validate: no existing pending order for user
  → Generate orderCode: "WB" + 8-char alphanumeric (e.g., WB7X3K9MA2)
  → Calculate amount from PRICING_TIERS
  → Insert order doc (status: pending, expiresAt: now+15min)
  → Build QR URL from SePay hosted endpoint
  → Return { orderId, orderCode, qrUrl, amount, expiresAt }
```

## Related Code Files

- Modify: `apps/api/src/payment/payment.controller.ts`
- Modify: `apps/api/src/payment/payment.service.ts`
- Modify: `packages/contracts/src/payment-contracts.ts` (if adjustments needed)

## Implementation Steps

1. Implement `PaymentService.createOrder(userId, tier, period)`:
   ```typescript
   async createOrder(userId: string, tier: TierId, period: OrderPeriod) {
     const orders = this.db.collection('orders');
     
     // Cancel any existing pending order for this user
     await orders.updateMany(
       { userId, status: 'pending' },
       { $set: { status: 'cancelled' } }
     );
     
     const orderCode = this.generateOrderCode(); // "WB" + nanoid(8, alphanumeric)
     const amount = this.calculateAmount(tier, period);
     const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
     
     const order = {
       userId,
       tier,
       period,
       amount,
       orderCode,
       status: 'pending',
       createdAt: new Date(),
       expiresAt,
     };
     
     const result = await orders.insertOne(order);
     
     const qrUrl = this.buildQrUrl(orderCode, amount);
     
     return {
       orderId: result.insertedId.toHexString(),
       orderCode,
       qrUrl,
       amount,
       expiresAt: expiresAt.toISOString(),
     };
   }
   ```

2. Implement `generateOrderCode()`:
   ```typescript
   private generateOrderCode(): string {
     const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars (0/O, 1/I/L)
     let code = 'WB';
     for (let i = 0; i < 8; i++) {
       code += chars[Math.floor(Math.random() * chars.length)];
     }
     return code;
   }
   ```

3. Implement `buildQrUrl()`:
   ```typescript
   private buildQrUrl(orderCode: string, amount: number): string {
     const params = new URLSearchParams({
       bank: this.config.sepay.bankCode,
       acc: this.config.sepay.accountNumber,
       amount: amount.toString(),
       des: orderCode,
       template: 'compact',
     });
     return `https://qr.sepay.vn/img?${params.toString()}`;
   }
   ```

4. Implement `calculateAmount()` — read from `PRICING_TIERS`:
   ```typescript
   private calculateAmount(tier: TierId, period: OrderPeriod): number {
     const tierConfig = PRICING_TIERS[tier];
     return period === 'yearly' ? tierConfig.annualPrice : tierConfig.price;
   }
   ```

5. Create `PaymentController`:
   ```typescript
   @UseGuards(AuthGuard)
   @Controller('payment')
   export class PaymentController {
     @Post('orders')
     async createOrder(@UserId() userId: string, @Body() body: CreateOrderRequest) {
       return this.paymentService.createOrder(userId, body.tier, body.period);
     }
     
     @Get('orders/:id')
     async getOrder(@UserId() userId: string, @Param('id') id: string) {
       return this.paymentService.getOrder(userId, id);
     }
     
     @Post('orders/:id/cancel')
     async cancelOrder(@UserId() userId: string, @Param('id') id: string) {
       return this.paymentService.cancelOrder(userId, id);
     }
   }
   ```

6. Add `GET /payment/orders/:id` to check order status (used by frontend poll fallback).

7. Add `POST /payment/orders/:id/cancel` for manual order cancellation from checkout page.

## Success Criteria

- [ ] `POST /payment/orders` returns valid QR URL with correct amount and order code
- [ ] Order code is unique (retry on duplicate key error)
- [ ] Previous pending orders cancelled when new order created
- [ ] QR URL embeddable in `<img>` tag and scannable
- [ ] `GET /payment/orders/:id` returns current order status
- [ ] Auth guard rejects unauthenticated requests
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- Order code collision: 32^8 = 1.1 trillion combinations. Practically impossible for our scale. Unique index catches any collision.
- `PRICING_TIERS` already has `price` (monthly) and `annualPrice` (yearly) as numeric VND values — no changes needed.
