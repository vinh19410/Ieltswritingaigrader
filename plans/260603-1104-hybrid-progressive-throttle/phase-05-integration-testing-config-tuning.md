---
phase: 5
title: "Integration Testing + Config Tuning"
status: pending
priority: P2
effort: "2h"
dependencies: [4]
---

# Phase 5: Integration Testing + Config Tuning

## Overview

End-to-end validation of the full throttle flow. Test all 3 paths (instant/queued/rejected). Tune default config values. Add Docker Compose Redis for local dev.

## Requirements

- Functional: all paths tested; config CRUD verified; dev environment documented
- Non-functional: local dev works without external Redis (Docker Compose)

## Related Code Files

- Create: `docker-compose.yml` (Redis service for local dev)
- Modify: `apps/api/.env.example` (add REDIS_URL)
- Modify: `README.md` (document Redis requirement + docker compose)

## Implementation Steps

1. Create `docker-compose.yml` at project root:
   ```yaml
   services:
     redis:
       image: redis:7-alpine
       ports:
         - "6379:6379"
   ```
2. Update `apps/api/.env.example`:
   ```
   REDIS_URL=redis://localhost:6379
   ```
3. Manual test plan:
   - Start Redis: `docker compose up redis -d`
   - Start API: `pnpm run dev`
   - Submit essays 1-8 → all should return instant
   - Submit essays 9-20 → should return queued, poll returns result after delay
   - Submit essay 21+ → should return rejected 429
   - Change config in MongoDB (`db.throttle_config.updateOne(...)`) → verify new limits take effect within 60s
4. Test worker resilience:
   - Kill Redis while job is pending → restart Redis → verify job completes
   - Simulate OpenAI failure → verify job marked "failed" → FE shows error
5. Update README:
   - Add Redis to requirements section
   - Add `docker compose up redis -d` to dev instructions
6. Performance baseline:
   - Measure poll endpoint latency (<50ms expected)
   - Verify no memory leaks in FE polling (React DevTools)
7. Config tuning documentation:
   ```
   db.throttle_config.updateOne(
     { plan: "student" },
     { $set: { instantLimit: 10, dailySoftCap: 25, cooldownMinutes: 2 } }
   )
   ```

## Success Criteria

- [ ] Full flow works: instant → queued → poll → result (local dev)
- [ ] Rejection at soft cap works correctly
- [ ] Docker Compose Redis starts without issues
- [ ] Config change in MongoDB reflects within 60s
- [ ] Worker recovers from Redis restart
- [ ] Failed OpenAI calls surface as "failed" to FE
- [ ] README updated with Redis instructions
- [ ] No regression on existing grading for users under threshold

## Risk Assessment

- Docker not installed on dev machine → document alternative: `brew install redis` or Upstash free tier
- Flaky test due to timing → use generous timeouts in manual test; no automated e2e for delayed jobs in CI (test sync path only)
