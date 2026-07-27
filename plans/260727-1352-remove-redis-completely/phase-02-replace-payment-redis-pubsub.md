---
phase: 2
title: "Replace payment Redis pub/sub"
status: pending
priority: P1
effort: "3-4h"
dependencies: [1]
---

# Phase 2: Replace payment Redis pub/sub

## Overview

Replace Redis-based payment completion publish/subscribe with process-local signaling that preserves the current SSE client behavior. The external API stays the same; only the transport for order completion changes.

## Requirements

- Functional: `POST /payment/webhook/sepay` still causes pending SSE order streams to receive the terminal event.
- Functional: `GET /payment/orders/:id/stream` keeps immediate terminal-state short circuit, post-subscribe DB recheck, heartbeat, and timeout behavior.
- Non-functional: no Redis connection attempts remain in payment code.

## Architecture

- Replace the Redis publisher/subscriber pattern with process-local multi-listener dispatch (`Map<orderId, Set<handler>>` or `EventEmitter` with multiple listeners per order id). Redis today fans out to every SSE subscriber; a single-slot `Map<orderId, listener>` would break multi-tab checkout.
- `PaymentService.handleWebhook()` remains the source of truth after MongoDB order update and subscription activation.
- Every active SSE stream registers its own listener for the order id and must unregister only that listener on completion, timeout, or client disconnect.
- Terminal SSE payloads must use the client-facing event name `payment_confirmed` on publish, post-subscribe DB recheck, and immediate short-circuit paths (map DB `completed` → `payment_confirmed`). Checkout UI only treats `payment_confirmed` as the SSE success event.
- Teardown must be idempotent: one `closed` guard clears timeout + heartbeat interval + removes the listener before completing the stream.

## Related Code Files

- Modify: `apps/api/src/payment/payment-event.service.ts`
- Modify: `apps/api/src/payment/payment.service.ts`
- Modify: `apps/api/src/payment/payment.controller.ts`
- Modify: `apps/api/src/payment/payment.module.ts`
- Review: `apps/web/src/routes/_fullscreen/checkout.tsx` (SSE event contract)
- Optional tests: `apps/api/src/payment/*.test.ts`

## Implementation Steps

1. Replace `ioredis` publisher/subscriber code with process-local multi-listener order event dispatch.
2. Preserve the race-window protection by keeping the DB status recheck after listener registration; emit `payment_confirmed` when status is already terminal/`completed`.
3. Ensure listener cleanup runs for terminal event, timeout, subscribe failure, and disconnect paths via one idempotent teardown.
4. Add or update focused tests for multi-listener fan-out, event-name contract, and cleanup-sensitive behavior if coverage is missing.

## Success Criteria

- [x] Payment code no longer imports `ioredis`.
- [x] A completed payment wakes **all** matching SSE streams for that order without Redis.
- [x] Timeout and heartbeat behavior remain intact.
- [x] Terminal SSE events use `payment_confirmed` (not raw DB `completed`) on publish, recheck, and short-circuit.
- [x] Listener cleanup paths are explicit and test-covered or manually verified.

## Risk Assessment

This phase assumes one Nest process owns both the webhook request and the SSE connection. If deployment later scales horizontally, this transport will not cross processes. That limitation is accepted and must be documented, not silently hidden.

Webhook auth hardening for `/sepay-payment` and empty `SEPAY_WEBHOOK_KEY` is out of scope (HOLD SCOPE); pre-existing, not introduced by Redis removal.

<!-- Updated: Red Team Session 1 - multi-listener fan-out, payment_confirmed contract, idempotent teardown -->
