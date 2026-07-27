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

- Replace the injected Redis provider with a local cache service backed by `Map` plus per-entry expiry metadata.
- Preserve four cache families already present:
  - leaderboard page payloads
  - stale fallback payloads
  - per-user rank cache, including sentinel `0`
  - Clerk user identity cache
- Keep cache ownership inside the API process; no persistence across restarts.

## Related Code Files

- Modify: `apps/api/src/leaderboard/leaderboard-cache.service.ts`
- Modify: `apps/api/src/leaderboard/leaderboard.module.ts`
- Modify: `apps/api/src/leaderboard/leaderboard.service.ts`
- Optional tests: `apps/api/src/leaderboard/*.test.ts`

## Implementation Steps

1. Introduce a process-local cache implementation that mirrors the current methods used by `LeaderboardService`.
2. Remove the Redis provider and simplify module wiring so no config-driven Redis bootstrap remains.
3. Preserve stale-while-revalidate behavior and rank sentinel caching.
4. Add or update focused tests or manual checks around repeated reads, stale fallback, and identity caching.

## Success Criteria

- [ ] Leaderboard code no longer imports `ioredis`.
- [ ] Repeated leaderboard reads work without Redis and without contract drift.
- [ ] The rank `0` sentinel behavior is preserved.
- [ ] Cached identity and payload expiration rules are explicit in code.

## Risk Assessment

The risk here is behavioral drift rather than outright breakage: if the new cache loses stale fallback or rank sentinel behavior, MongoDB/Clerk load and leaderboard latency can regress. Limit the change to parity with the currently used methods.
