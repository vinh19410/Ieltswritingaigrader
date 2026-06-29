---
phase: 1
title: "Setup BullMQ + Redis + Throttle Config"
status: pending
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Setup BullMQ + Redis + Throttle Config

## Overview

Install BullMQ + Redis dependencies, create the `throttle-config` module with MongoDB-backed dynamic config, and set up the Redis connection for the queue system.

## Requirements

- Functional: throttle config CRUD in MongoDB; BullMQ queue connection; env-based Redis URL
- Non-functional: config cached in memory with TTL to avoid DB reads per request

## Architecture

```
ThrottleConfigService → MongoDB `throttle_config` collection
  ↓ (cached 60s)
ThrottleGuard reads config per request

BullMQ Queue → Redis (REDIS_URL env)
```

## Related Code Files

- Create: `apps/api/src/throttle-config/throttle-config.service.ts`
- Create: `apps/api/src/throttle-config/throttle-config.module.ts`
- Create: `apps/api/src/queue/queue.module.ts`
- Modify: `apps/api/package.json` (add `@nestjs/bullmq`, `bullmq`, `ioredis`)
- Modify: `apps/api/src/app.module.ts` (import new modules)

## Implementation Steps

1. Install deps: `pnpm --filter @writebuddy/api add @nestjs/bullmq bullmq ioredis`
2. Add `REDIS_URL` to `.env.example` with default `redis://localhost:6379`
3. Create `apps/api/src/queue/queue.module.ts`:
   - Import `BullModule.forRootAsync()` with `REDIS_URL` from ConfigService
   - Register queue named `grading`
   - Export BullModule
4. Create `apps/api/src/throttle-config/throttle-config.service.ts`:
   - `getConfig()` → returns `{ instantLimit, dailySoftCap, cooldownMinutes, enabled }` (single config, no per-plan lookup — YAGNI)
   - In-memory cache with 60s TTL (simple variable + timestamp)
   - `ensureDefaults()` on module init — upsert default config doc
5. Create `apps/api/src/throttle-config/throttle-config.module.ts`:
   - Provide and export `ThrottleConfigService`
6. Register both modules in `app.module.ts`
7. Typecheck: `pnpm --filter @writebuddy/api typecheck`

## Default Config Values

```json
{
  "plan": "student",
  "instantLimit": 8,
  "dailySoftCap": 20,
  "cooldownMinutes": 3,
  "enabled": true,
  "updatedAt": "<now>"
}
```

## Success Criteria

- [ ] `@nestjs/bullmq` and `bullmq` installed, typecheck passes
- [ ] `ThrottleConfigService.getConfig("student")` returns default config
- [ ] BullMQ connects to Redis on app startup (logged)
- [ ] Config cached — repeated calls within 60s don't hit MongoDB

## Risk Assessment

- Redis not available locally → provide Docker compose snippet + fallback error message
- Config cache stale → 60s TTL is acceptable; admin changes take effect within 1 min
