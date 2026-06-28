# Phase 2 — Backend Leaderboard Module

## Context Links
- Parent: `plan.md`
- Depends on: `phase-01-contracts-and-indexes.md`
- Redis pattern: `apps/api/src/queue/queue.module.ts`
- Grading module pattern: `apps/api/src/grading/grading.module.ts`
- Auth guard: `apps/api/src/auth/auth.guard.ts`
- Clerk client: `apps/api/src/throttle/tier-aware-quota.guard.ts`

## Overview
- Priority: High (blocks Phase 3 frontend)
- Status: pending
- NestJS module with controller + service. Aggregation pipelines for 3 ranking tabs, Redis caching, Clerk user identity resolution.

## Key Insights
- **Redis**: Create dedicated IoRedis provider in LeaderboardModule (don't couple to BullMQ's internal connection). Same REDIS_URL, separate connection — cheap and isolated.
- Clerk SDK already imported for auth guard — reuse `clerkClient.users.getUserList()` for batch identity
- `grading_results` has `{userId: 1, gradedAt: -1}` index already — new `{gradedAt: -1, userId: 1}` optimizes time-window-first scans
- After Phase 1 backfill migration, `task` field exists on all `grading_results` — no `$lookup` to essays needed
- **Most Improved**: only show users with improvement >= 0 (exclude band decrease)
- **Tiebreaker**: when same value, higher totalSubmissions = higher rank

## Requirements

**Functional:**
- `GET /leaderboard` endpoint with query validation
- 3 aggregation pipelines (highest_band, most_improved, most_active)
- Time window filtering (weekly = last 7 days, monthly = last 30 days)
- Task filtering via `task` field on `grading_results` (denormalized)
- Min 3 submissions threshold
- "Most Active" quality gate: only count submissions with overallBand >= 4.0
- Current user position calculation (cached separately)
- Clerk user identity resolution (display name + avatar)
- Rate limiting by IP (ThrottleGuard), cap skip ≤ 200, limit ≤ 20

**Non-functional:**
- Redis cache: TTL 300s ±30s jitter, key pattern `leaderboard:{tab}:{period}:{task}:{skip}:{limit}`
- User rank cache: TTL 300s ±30s, key `leaderboard:rank:{userId}:{tab}:{period}:{task}`
- Clerk user cache: TTL 3600s, key pattern `clerk_user:{userId}`
- Batch Clerk lookups (max 100 per call)
- Stale-while-revalidate: serve expired cache while refreshing in background (prevent stampede)

## Architecture

```
Controller (validate query, extract userId from auth)
    → Service.getLeaderboard(query, userId)
        → Check Redis cache
        → If miss: run aggregation pipeline
        → Resolve user identities (Clerk batch + cache)
        → Compute current user rank (separate pipeline if not in page)
        → Cache result
        → Return response
```

## Related Code Files

**Create:**
- `apps/api/src/leaderboard/leaderboard.module.ts`
- `apps/api/src/leaderboard/leaderboard.controller.ts`
- `apps/api/src/leaderboard/leaderboard.service.ts`
- `apps/api/src/leaderboard/leaderboard-aggregation-builder.ts` — pipeline factories per tab
- `apps/api/src/leaderboard/leaderboard-cache.service.ts` — Redis caching with jitter + stale-while-revalidate

**Modify:**
- `apps/api/src/app.module.ts` — register LeaderboardModule
- `apps/api/src/grading/grading.service.ts` — add `task: essay.task` to `grading_results` insert (line ~131)

## Implementation Steps

1. Create `leaderboard.module.ts`:
   - Import DatabaseModule, ConfigModule
   - Provide LeaderboardService
   - Export LeaderboardController

2. Create `leaderboard.controller.ts`:
   - `@Get()` with `@Query()` validated against `leaderboardQuerySchema`
   - Apply ThrottleGuard (rate limit by IP, e.g. 30 req/min)
   - Validate: `skip` capped at 200, `limit` capped at 20
   - Auth guard applied (optional: if no user, currentUser = null)

3. Create `leaderboard-aggregation-builder.ts`:
   - `buildHighestBandPipeline(period, task, skip, limit)` — $match by gradedAt window + task (direct field, no $lookup) → $group by userId with $max overallBand + $sum count → $match count >= 3 → $sort by maxBand desc, totalSubmissions desc (tiebreaker) → $facet for data + total count
   - `buildMostImprovedPipeline(...)` — $match window + task → $sort gradedAt asc → $group by userId with $first/$last overallBand + $sum count → $match count >= 2 → $addFields improvement → $match improvement >= 0 → $sort improvement desc, totalSubmissions desc → $facet
   - `buildMostActivePipeline(...)` — $match window + task + overallBand >= 4.0 → $group by userId with $sum count → $match count >= 3 → $sort count desc, no tiebreaker needed → $facet
   - Helper: `getDateFilterForPeriod(period)` returns { $gte: Date } or {} for all_time
   - Helper: `buildTaskMatchStage(task)` returns { task: 'task1'|'task2' } or {} for 'all'

4. Create `leaderboard-cache.service.ts`:
   - Inject: Redis (IoRedis)
   - `get(key)` / `set(key, data, ttlWithJitter)` — TTL = 300 ± random(0-30)s
   - Stale-while-revalidate: on cache miss, check `{key}:stale` (TTL 600s). If stale exists, return it immediately and trigger async refresh. If not, run pipeline synchronously.
   - `cacheUserRank(userId, tab, period, task, rank)` — separate key, same jitter TTL

5. Create `leaderboard.service.ts`:
   - Inject: Db, LeaderboardCacheService, ConfigService
   - `getLeaderboard(query, userId?)`:
     - Build cache key → check via cache service (stale-while-revalidate)
     - If miss: run appropriate pipeline
     - Resolve Clerk identities for all userIds in result
     - Cache raw aggregation result
     - Return formatted response
   - `getCurrentUserPosition(userId, pipeline-params)`:
     - Check user rank cache first
     - If miss: count users with higher value = rank, cache result
   - `resolveUserIdentities(userIds: string[])`:
     - Check Redis for each `clerk_user:{id}`
     - Batch-fetch missing from Clerk API
     - Cache resolved users (TTL 1h)
     - Return map of userId → { displayName, avatarUrl }

6. Register in `app.module.ts`

7. Modify `grading.service.ts`: add `task: essay.task` to the `grading_results` insert document

## Todo

- [ ] Create leaderboard module, controller, service
- [ ] Build 3 aggregation pipelines
- [ ] Implement Redis caching layer
- [ ] Implement Clerk identity resolution with batch + cache
- [ ] Implement current user rank computation
- [ ] Register module in app.module.ts
- [ ] Run typecheck
- [ ] Manual test with curl/Postman

## Success Criteria
- `GET /leaderboard?tab=highest_band&period=all_time&task=all` returns valid response
- Redis cache hit on second request within 5 min
- Current user position returned even if not in top 20
- Typecheck passes

## Risk Assessment
| Risk | Mitigation |
|------|-----------|
| Aggregation timeout on large datasets | Set maxTimeMS; Redis cache means worst case 1 slow query per 5 min; task denormalized so no $lookup |
| Clerk rate limit (100 req/min) | Batch API + 1-hour cache per user |
| Redis connection failure | Graceful fallback: skip cache, run aggregation directly |

## Security Considerations
- Auth optional for viewing leaderboard (public data)
- Auth required for currentUser position
- No PII beyond Clerk public profile (display name, avatar)

## Next Steps
- Phase 3 builds frontend consuming this endpoint
