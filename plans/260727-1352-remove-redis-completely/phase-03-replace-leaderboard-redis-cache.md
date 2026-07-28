---
phase: 3
title: "Replace leaderboard Redis cache"
status: pending
priority: P1
effort: "3-4h"
dependencies: [2]
---

# Phase 3: Replace leaderboard Redis cache

## Overview

Remove Redis from leaderboard caching while preserving the response contract and current cache intent. The replacement is a process-local in-memory TTL cache that supports fresh entries, stale fallback, rank sentinel caching, and cached Clerk identities.

## Requirements

- Functional: leaderboard endpoints must still return the same response shape and ranking semantics.
- Functional: fresh/stale behavior must remain good enough to avoid obvious repeated heavy work.
- Non-functional: `LeaderboardModule` must stop constructing a Redis client.

## Architecture

- Replace the injected Redis provider with a local cache service backed by `Map` plus dual expiry metadata per payload entry: `freshExpiresAt` (BASE_TTL 300 + jitter ≤30) and `staleExpiresAt` (STALE_TTL 600 from write), matching current dual-key Redis behavior.
- Preserve four cache families already present:
  - leaderboard page payloads (fresh + stale-while-revalidate)
  - stale fallback payloads
  - per-user rank cache, including sentinel `0`
  - Clerk user identity cache (TTL 3600)
- Rank API must distinguish miss (`null`) from sentinel `0` without truthiness checks on numbers (`val == null` / `has(key)`, never `if (val)`).
- Keep cache ownership inside the API process; no persistence across restarts. Unbounded LRU is YAGNI for this change under HOLD SCOPE.

## Related Code Files

- Modify: `apps/api/src/leaderboard/leaderboard-cache.service.ts`
- Modify: `apps/api/src/leaderboard/leaderboard.module.ts`
- Modify: `apps/api/src/leaderboard/leaderboard.service.ts`
- Optional tests: `apps/api/src/leaderboard/*.test.ts`

## Implementation Steps

1. Introduce a process-local cache implementation that mirrors the current methods used by `LeaderboardService`, including dual fresh/stale expiry and identity TTL 3600.
2. Remove the Redis provider and simplify module wiring so no config-driven Redis bootstrap remains.
3. Preserve stale-while-revalidate behavior and rank sentinel caching with null-safe `0` handling.
4. Add or update focused tests around repeated reads, stale fallback, rank `0` round-trip, and identity caching.

## Success Criteria

- [x] Leaderboard code no longer imports `ioredis`.
- [x] Repeated leaderboard reads work without Redis and without contract drift.
- [x] Fresh miss + stale hit returns `isStale: true` until stale expiry; then miss.
- [x] The rank `0` sentinel round-trips as `0` (not treated as miss).
- [x] Cached identity and payload expiration rules are explicit in code (300+jitter / 600 / 3600).

## Risk Assessment

The risk here is behavioral drift rather than outright breakage: if the new cache loses stale fallback or rank sentinel behavior, MongoDB/Clerk load and leaderboard latency can regress. Limit the change to parity with the currently used methods.

<!-- Updated: Red Team Session 1 - dual TTL SWR, sentinel 0 null-safety -->
