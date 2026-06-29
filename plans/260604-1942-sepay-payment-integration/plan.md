---
title: "SePay Payment Integration for Upgrade to Premium"
description: "Wire SePay VietQR payment to enable Premium tier upgrade. Covers order creation, webhook confirmation, SSE real-time UX, subscription lifecycle, BullMQ schedulers, Resend email notifications, and full frontend checkout + management UI."
status: pending
priority: P1
branch: "main"
tags: [payment, sepay, subscription, vietqr, resend]
blockedBy: []
blocks: []
created: "2026-06-04T13:05:01.333Z"
createdBy: "ck:plan"
source: skill
---

# SePay Payment Integration for Upgrade to Premium

## Overview

Enable real payment flow so users can upgrade from Free to Premium tier (59,000đ/month or 499,000đ/year) via SePay VietQR bank transfer. System generates unique QR code per order, SePay webhook confirms payment, SSE pushes real-time confirmation to frontend, subscription activates immediately.

**Brainstorm report:** `plans/reports/brainstorm-260604-1942-sepay-payment-integration-report.md`

## Key Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Provider | SePay (VietQR) | Low fees, all VN banks, QR-based |
| Confirmation UX | SSE (Server-Sent Events) | Real-time, leverages existing Redis |
| Email | Resend | Modern API, free tier 100/day |
| Order TTL | 15 minutes | Prevents stale QR codes |
| Billing | One-time per period + reminder-based renewal | SePay can't auto-charge |
| Expiry | Hard downgrade immediately | No grace period |
| Tier | Premium only (Pro disabled) | MVP scope |

## Architecture

```
User → POST /payment/orders → creates order + returns QR URL
User → GET /payment/orders/:id/stream → SSE connection
User scans QR → bank transfer → SePay webhook → POST /payment/webhook/sepay
Webhook handler → matches transferContent → completes order → activates sub
Redis pub/sub → SSE pushes payment_confirmed → frontend redirects

BullMQ crons:
  - expire-orders: every 1min, expire orders past 15min TTL
  - check-subscriptions: daily 00:05, downgrade expired subs
  - send-reminders: daily 09:00, email+flag users 3 days before expiry
```

## SePay Integration Details

- **QR URL**: `https://qr.sepay.vn/img?bank={CODE}&acc={ACC}&amount={AMOUNT}&des={ORDER_CODE}&template=compact`
- **Webhook auth**: API Key header (`Authorization: Apikey {KEY}`)
- **Webhook IP whitelist**: `172.236.138.20`, `172.233.83.68`, `171.244.35.2`, `151.158.108.68`, `151.158.109.79`, `103.255.238.139`
- **Webhook retry**: 7 attempts, Fibonacci intervals, 5h total
- **Rate limit**: 3 req/sec on userapi
- **Match by**: `content` field in webhook payload contains the `des` from QR

## New MongoDB Collections

| Collection | Purpose | Key Fields |
|------------|---------|------------|
| `orders` | Payment orders | userId, tier, period, amount, orderCode, status, expiresAt |
| `subscriptions` | Active subscriptions | userId, tier, period, startDate, endDate, autoRenew, status |
| `transactions` | Payment audit log | userId, orderId, amount, sepayId, bankGateway, transactionDate |

## New Environment Variables

```
SEPAY_BANK_CODE=         # Bank code (e.g., MBBank)
SEPAY_ACCOUNT_NUMBER=    # Bank account number
SEPAY_API_TOKEN=         # For transaction lookup API
SEPAY_WEBHOOK_KEY=       # API key for webhook auth
RESEND_API_KEY=          # Resend email API key
RESEND_FROM_EMAIL=       # e.g., noreply@writebuddy.vn
```

## Phases

| Phase | Name | Status | Effort | Dependencies |
|-------|------|--------|--------|--------------|
| 1 | [Database Schemas and Module Scaffolding](./phase-01-database-schemas-and-module-scaffolding.md) | Pending | 2h | — |
| 2 | [Payment Module Order Creation and QR Generation](./phase-02-payment-module-order-creation-and-qr-generation.md) | Pending | 3h | Phase 1 |
| 3 | [SePay Webhook Handler and SSE Real-time Stream](./phase-03-sepay-webhook-handler-and-sse-real-time-stream.md) | Pending | 4h | Phase 2 |
| 4 | [Subscription Module Activation and Lifecycle](./phase-04-subscription-module-activation-and-lifecycle.md) | Pending | 3h | Phase 3 |
| 5 | [BullMQ Schedulers for Expiry and Reminders](./phase-05-bullmq-schedulers-for-expiry-and-reminders.md) | Pending | 2h | Phase 4 |
| 6 | [Notification Module with Resend Email](./phase-06-notification-module-with-resend-email.md) | Pending | 2h | Phase 4 |
| 7 | [Frontend Checkout Page with QR and SSE](./phase-07-frontend-checkout-page-with-qr-and-sse.md) | Pending | 4h | Phase 3 |
| 8 | [Frontend Subscription Management and Renewal UI](./phase-08-frontend-subscription-management-and-renewal-ui.md) | Pending | 3h | Phase 4, 7 |

**Total estimated effort:** ~23h

## Dependencies

- **External**: Resend account + domain verification
- **Internal**: Redis already available (used by BullMQ in grading module)
- **Internal**: PRICING_TIERS already has `price` (monthly) and `annualPrice` (yearly) fields

## Validation Decisions

| # | Question | Decision |
|---|----------|----------|
| V1 | blockedBy mvp-pricing-adjustment? | Removed — PRICING_TIERS already has correct VND values |
| V2 | SePay account timing | Ready now — user will set up before Phase 3 |
| V3 | SSE auth method | Fetch-based ReadableStream (custom headers supported) |
| V4 | Late webhook after sub expiry | Reject — order expired, user must create new |
| V5 | User email source | Clerk Backend API on-demand (lazy fetch) |
| V6 | Manual order cancel | Yes — cancel button on checkout page |
| V7 | Multiple pending orders | No — 1 order/user, old cancelled on new |

## Verification Fixes

| Plan says | Actual in codebase | Fix |
|-----------|-------------------|-----|
| `ClerkAuthGuard` | `AuthGuard` from `../auth/auth.guard.ts` | Use `AuthGuard` |
| `@CurrentUser()` | `@UserId()` from `../auth/user-id.decorator.ts` | Use `@UserId()` — returns string (clerkId) |
| `monthlyPrice` / `yearlyPrice` | `price` / `annualPrice` | Use actual field names |

## Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Webhook delay (30s–5min) | Medium | SSE keeps user waiting with progress UI; poll fallback on reconnect |
| Duplicate webhook delivery | High | Idempotent handler keyed on `sepayId`; order status FSM prevents double-activate |
| SePay downtime | Medium | Manual bank transfer instructions shown; admin can manually activate |
| Transfer content mismatch | Medium | Normalize content before matching (uppercase, trim); partial match fallback |
| Order expires while user transferring | Low | 15min is generous for QR scan; show countdown in UI |

## Validation Log

### Verification Results
- Claims checked: 12
- Verified: 8 | Failed: 3 | Unverified: 1
- Tier: Full (8 phases)
- Failures fixed:
  - `ClerkAuthGuard` → `AuthGuard` (all phase files updated)
  - `@CurrentUser()` → `@UserId()` (all phase files updated)
  - `monthlyPrice`/`yearlyPrice` → `price`/`annualPrice` (Phase 2 updated)

### Interview Summary (7 questions, 2 rounds)
- Removed stale `blockedBy` dependency
- Confirmed SSE via fetch ReadableStream
- Added manual cancel button to checkout flow
- Confirmed Clerk API for email (no MongoDB sync)
- Confirmed strict expiry (no grace window for late webhooks)

### Whole-Plan Consistency Sweep
- All phase files use `AuthGuard` + `@UserId()` — consistent
- All price references use `price`/`annualPrice` — consistent
- Cancel order flow added to Phase 2 controller + Phase 7 UI — consistent
- No stale `ClerkAuthGuard` or `@CurrentUser()` references remain
- No contradictions found across plan files
- **Result: PASS — ready for implementation**

## Red Team Review

### Session — 2026-06-04
**Findings:** 15 unique (15 accepted, 0 rejected after evidence filter)
**Severity breakdown:** 4 Critical, 8 High, 3 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| RT-1 | TTL index deletes completed orders | Critical | Accept | Phase 1 |
| RT-2 | BullMQ uses wrong `@Process` API | Critical | Accept | Phase 5 |
| RT-3 | Webhook API key timing attack | Critical | Accept | Phase 3 |
| RT-4 | Webhook dedup race (non-atomic) | High | Accept | Phase 3 |
| RT-5 | ThrottlerGuard blocks webhook | Critical | Accept | Phase 3 |
| RT-6 | No Zod validation on webhook payload | High | Accept | Phase 3 |
| RT-7 | SSE Redis subscriber leaks (no timeout) | High | Accept | Phase 3 |
| RT-8 | Subscribe-before-publish race | High | Accept | Phase 3 |
| RT-9 | Non-atomic activate + tier update | High | Accept | Phase 4 |
| RT-10 | `user.email` from MongoDB doesn't exist | High | Accept | Phase 6 |
| RT-11 | Index creation diverges from centralized pattern | Medium | Accept | Phase 1 |
| RT-12 | Frontend `fetchApi` doesn't exist | Critical | Accept | Phase 7, 8 |
| RT-13 | User doc may not exist (no upsert) | High | Accept | Phase 4 |
| RT-14 | UI "7-day free trial" copy stale | Medium | Accept | Phase 7 |
| RT-15 | Scheduler queues outside QueueModule | Medium | Accept | Phase 5 |

### Whole-Plan Consistency Sweep (Post Red Team)
- Files reread: plan.md + all 8 phase files
- Decision deltas checked: 15
- Reconciled stale references: 7 (TTL index removed, @Process→WorkerHost, fetchApi→fetch, profile path, email source, queue registration, trial copy)
- Unresolved contradictions: 0
- **Result: PASS — ready for implementation**
