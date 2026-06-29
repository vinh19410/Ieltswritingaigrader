---
phase: 1
title: "Database Schemas and Module Scaffolding"
status: pending
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Database Schemas and Module Scaffolding

## Overview

Create MongoDB collections (orders, subscriptions, transactions) with proper indexes, scaffold NestJS modules (payment, subscription, notification), and add new env config.

## Requirements

- Functional: Collections with indexes, module skeletons registered in AppModule, config validated at startup
- Non-functional: Indexes support query patterns (lookup by orderCode, userId, status)

## Architecture

Follows existing pattern: inject `MONGO_DB` → access collections directly in services. Each module owns its `ensureIndexes()` call.

## Related Code Files

- Create: `apps/api/src/payment/payment.module.ts`
- Create: `apps/api/src/payment/payment.service.ts`
- Create: `apps/api/src/payment/payment.controller.ts`
- Create: `apps/api/src/subscription/subscription.module.ts`
- Create: `apps/api/src/subscription/subscription.service.ts`
- Create: `apps/api/src/subscription/subscription.controller.ts`
- Create: `apps/api/src/notification/notification.module.ts`
- Create: `apps/api/src/notification/notification.service.ts`
- Create: `apps/api/src/config/payment.config.ts`
- Modify: `apps/api/src/app.module.ts` (register new modules)
- Modify: `apps/api/.env.example` (add new env vars)
- Create: `packages/contracts/src/payment-contracts.ts`
- Create: `packages/contracts/src/subscription-contracts.ts`

## Implementation Steps

1. Create `apps/api/src/config/payment.config.ts` — registerAs config namespace:
   ```typescript
   export default registerAs('payment', () => ({
     sepay: {
       bankCode: process.env.SEPAY_BANK_CODE,
       accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
       apiToken: process.env.SEPAY_API_TOKEN,
       webhookKey: process.env.SEPAY_WEBHOOK_KEY,
     },
     resend: {
       apiKey: process.env.RESEND_API_KEY,
       fromEmail: process.env.RESEND_FROM_EMAIL || 'noreply@writebuddy.vn',
     },
   }));
   ```

2. Create shared contracts in `packages/contracts/src/payment-contracts.ts`:
   ```typescript
   export type OrderStatus = 'pending' | 'completed' | 'expired' | 'cancelled';
   export type OrderPeriod = 'monthly' | 'yearly';
   
   export interface CreateOrderRequest {
     tier: 'student';
     period: OrderPeriod;
   }
   
   export interface CreateOrderResponse {
     orderId: string;
     orderCode: string;
     qrUrl: string;
     amount: number;
     expiresAt: string;
   }
   
   export interface OrderStatusResponse {
     status: OrderStatus;
     completedAt?: string;
   }
   ```

3. Create `packages/contracts/src/subscription-contracts.ts`:
   ```typescript
   export type SubscriptionStatus = 'active' | 'cancelled' | 'expired';
   
   export interface SubscriptionResponse {
     tier: string;
     period: 'monthly' | 'yearly';
     startDate: string;
     endDate: string;
     autoRenew: boolean;
     status: SubscriptionStatus;
   }
   
   export interface TransactionResponse {
     id: string;
     amount: number;
     orderCode: string;
     transactionDate: string;
     bankGateway: string;
   }
   ```

4. Create `payment.module.ts` with `ConfigModule.forFeature(paymentConfig)`, `OnModuleInit` calling `ensureIndexes()`.

5. Add new indexes to the **existing** `apps/api/src/database/ensure-indexes.service.ts` (centralized pattern — RT-11):
   ```typescript
   // In the existing ensureIndexes() method, add:
   const orders = db.collection('orders');
   await orders.createIndex({ orderCode: 1 }, { unique: true });
   await orders.createIndex({ userId: 1, status: 1 });
   await orders.createIndex({ status: 1, expiresAt: 1 }); // for expire cron
   // NO TTL index — cron handles expiry, documents kept for audit (RT-1)
   
   const subs = db.collection('subscriptions');
   await subs.createIndex({ userId: 1 }, { unique: true });
   await subs.createIndex({ status: 1, endDate: 1 }); // for expiry cron
   
   const txns = db.collection('transactions');
   await txns.createIndex({ userId: 1, transactionDate: -1 });
   await txns.createIndex({ sepayId: 1 }, { unique: true }); // dedup (RT-4)
   await txns.createIndex({ orderId: 1 });
   ```

6. Create module skeletons (`payment.module.ts`, `subscription.module.ts`, `notification.module.ts`) — NO `ensureIndexes()` per module (RT-11). Import `AuthModule` in payment and subscription modules (RT-5 pre-req).

7. Create `notification.module.ts` and `notification.service.ts` (skeleton only, implementation in Phase 6).

8. Register all modules in `app.module.ts`.

9. Update `apps/api/.env.example` with new vars (no values, just keys).

10. Export new contracts from `packages/contracts/src/index.ts`.

## Success Criteria

- [ ] `orders`, `subscriptions`, `transactions` collections created on API startup
- [ ] Indexes verified via MongoDB shell or startup logs
- [ ] All 3 new modules registered in AppModule without errors
- [ ] `pnpm run typecheck` passes
- [ ] Env config validates at startup (logs warning for missing SEPAY vars)

## Risk Assessment

- No TTL index on orders (RT-1) — cron in Phase 5 handles expiry. Old orders stay for audit; add manual cleanup script later if needed.
- Modules import `AuthModule` for guard dependency resolution (RT-5 pre-req).
