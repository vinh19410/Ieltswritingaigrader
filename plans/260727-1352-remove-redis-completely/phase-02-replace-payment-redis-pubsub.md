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

- Replace the Redis publisher/subscriber pattern with an in-memory subscriber registry or `EventEmitter2`-backed dispatch inside the Nest process.
- `PaymentService.handleWebhook()` remains the source of truth after MongoDB order update and subscription activation.
- Each active SSE stream registers exactly one listener keyed by order id and must always unregister on completion, timeout, or client disconnect.

## Related Code Files

- Modify: `apps/api/src/payment/payment-event.service.ts`
- Modify: `apps/api/src/payment/payment.service.ts`
- Modify: `apps/api/src/payment/payment.controller.ts`
- Modify: `apps/api/src/payment/payment.module.ts`
- Optional tests: `apps/api/src/payment/*.test.ts`

## Implementation Steps

1. Replace `ioredis` publisher/subscriber code with process-local order event dispatch.
2. Preserve the race-window protection by keeping the DB status recheck after listener registration.
3. Ensure listener cleanup runs for terminal event, timeout, subscribe failure, and disconnect paths.
4. Add or update focused tests for event delivery and cleanup-sensitive behavior if coverage is missing.

## Success Criteria

- [ ] Payment code no longer imports `ioredis`.
- [ ] A completed payment wakes the matching SSE stream without Redis.
- [ ] Timeout and heartbeat behavior remain intact.
- [ ] Listener cleanup paths are explicit and test-covered or manually verified.

## Risk Assessment

This phase assumes one Nest process owns both the webhook request and the SSE connection. If deployment later scales horizontally, this transport will not cross processes. That limitation is accepted and must be documented, not silently hidden.
