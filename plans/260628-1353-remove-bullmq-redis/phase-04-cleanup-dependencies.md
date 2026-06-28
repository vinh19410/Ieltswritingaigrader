---
phase: 4
title: "Cleanup Dependencies"
status: pending
effort: "S"
dependencies: [2, 3]
---

# Phase 4: Cleanup Dependencies

## Overview

Uninstall BullMQ packages, remove `REDIS_URL` env var references, verify the app boots and compiles clean.

## Files to Modify

- `apps/api/package.json` — remove `@nestjs/bullmq`, `bullmq`
- `apps/api/src/app.module.ts` — verify no remaining BullMQ/QueueModule imports
- `.env.example` (if exists) — remove `REDIS_URL`
- `render.yaml` or deployment config — remove Redis service if provisioned there
- `docs/system-architecture.md` — update to reflect no Redis

## Implementation Steps

1. Uninstall packages:
   ```bash
   pnpm --filter api remove @nestjs/bullmq bullmq
   ```

2. Verify no remaining imports:
   ```bash
   grep -r "bullmq\|BullMQ\|BullModule\|InjectQueue\|REDIS_URL" apps/api/src --include="*.ts"
   ```
   Expected: zero results.

3. Run typecheck:
   ```bash
   pnpm --filter api exec tsc --noEmit
   ```

4. Run build:
   ```bash
   pnpm --filter api build
   ```

5. Check `render.yaml` or Render dashboard — if a Redis add-on is configured, it can be removed after confirming no other service depends on it.

6. Remove `REDIS_URL` from `.env.example` and any deployment env var documentation.

## Success Criteria

- [ ] `@nestjs/bullmq` and `bullmq` absent from `package.json`
- [ ] `grep` for bullmq/BullMQ/InjectQueue returns zero hits in `apps/api/src`
- [ ] `tsc --noEmit` passes
- [ ] `pnpm build` (api) succeeds
- [ ] App starts without `REDIS_URL` set

## Risk Assessment

Minimal. Removing unused packages can't break runtime behavior. The only risk is a missed import — the typecheck gate catches that.
