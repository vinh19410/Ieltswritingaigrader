---
title: "Remove Redis completely"
description: "Eliminate the remaining Redis usage in payment SSE signaling and leaderboard caching, then remove Redis runtime/config/dependency references."
status: pending
priority: P1
effort: "1-2d"
tags: [api, payment, leaderboard, runtime]
branch: "develop"
blockedBy: []
blocks: []
created: 2026-07-27
---

# Remove Redis completely

## Overview

BullMQ was already removed, but the API still opens Redis connections for two app paths: payment order-status streaming and leaderboard caching. When Redis is absent, `ioredis` emits `ECONNREFUSED`, which is now pure operational noise and a real reliability risk because these code paths still assume Redis exists.

This plan removes Redis completely without expanding scope. Payment completion signaling moves to in-process event delivery that preserves the existing SSE contract. Leaderboard caching moves to process-local in-memory TTL storage. After the runtime no longer depends on Redis, this plan removes `ioredis`, `REDIS_URL`, Redis compose services, and operator docs that still describe Redis as required infrastructure.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Stop all app/runtime Redis connection attempts so `ECONNREFUSED` warnings disappear. | P1 |
| 2 | Preserve the current payment SSE and leaderboard API contracts. | P1 |
| 3 | Remove Redis from local/prod runtime docs, env examples, and package dependencies. | P1 |

## Non-Goals

- Add a distributed event bus, shared cache service, or multi-instance coordination.
- Re-architect payment flow beyond replacing Redis transport.
- Optimize leaderboard aggregation logic beyond preserving current cache behavior.

## Key Constraints

- User chose `HOLD SCOPE`.
- Single-process Nest runtime is acceptable for this change.
- No new infrastructure or external managed service.
- Existing API response shapes and SSE semantics must remain compatible.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Audit remaining Redis surface and lock the replacement contract](./phase-01-start.md) | Pending |
| 2 | [Phase 2: Replace payment Redis pub/sub](./phase-02-replace-payment-redis-pubsub.md) | Pending |
| 3 | [Phase 3: Replace leaderboard Redis cache](./phase-03-replace-leaderboard-redis-cache.md) | Pending |
| 4 | [Phase 4: Remove Redis dependency and runtime docs](./phase-04-remove-redis-dependency-and-runtime-docs.md) | Pending |

## Dependencies

Execution is sequential:

- Phase 1 defines the exact replacement boundaries.
- Phase 2 must land before cleanup so payment streaming no longer depends on Redis.
- Phase 3 removes the last cache/runtime Redis use.
- Phase 4 only runs after the app is fully Redis-free.

## Risks

- Payment event delivery becomes process-local; if the API ever runs multiple replicas, a webhook handled by another process would not wake the SSE subscriber.
- Subscriber cleanup bugs could leak memory or leave stale listeners.
- Simplifying the leaderboard cache too much could increase repeated MongoDB or Clerk load.
- Docs/config drift could leave operators still provisioning Redis after the code no longer needs it.

## Validation

```bash
pnpm --filter @writebuddy/api typecheck
pnpm --filter @writebuddy/api test
pnpm run build
rg -n "REDIS_URL|ioredis|redis:" .
docker compose config
```

Manual smoke after implementation:

1. Create an order, open `GET /payment/orders/:id/stream`, simulate a SePay webhook, confirm the stream emits the terminal event and closes.
2. Hit leaderboard endpoints repeatedly and confirm response shape stays stable without Redis.

## Success Criteria

- [ ] `apps/api` no longer imports or instantiates `ioredis`.
- [ ] Payment SSE still delivers completion/timeout behavior without Redis.
- [ ] Leaderboard responses still work with process-local caching.
- [ ] `REDIS_URL` and Redis compose services are removed from active runtime/config docs.
- [ ] Repo-wide Redis scan shows only historical/archive references that are intentionally retained.

## Open Questions

None.

<!-- slug: remove-redis-completely -->