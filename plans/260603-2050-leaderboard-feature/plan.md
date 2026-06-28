---
title: "Leaderboard Feature"
description: "Band-score leaderboard with 3 ranking tabs, time/task filters, Redis caching"
status: pending
priority: P2
effort: 6h
branch: main
tags: [leaderboard, gamification, mongodb-aggregation, redis]
created: 2026-06-03
---

# Leaderboard Feature — Implementation Plan

## Context

- Brainstorm: `plans/reports/brainstorm-260603-2050-leaderboard-ranking-criteria-report.md`
- Approach: Real-time MongoDB aggregation + Redis cache (5 min TTL)
- Existing placeholder: `apps/web/src/routes/_app/leaderboard.tsx`

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | Contracts & Indexes | pending | 45min |
| 2 | Backend — Leaderboard Module | pending | 2.5h |
| 3 | Frontend — Leaderboard UI | pending | 2h |
| 4 | Integration Testing & Polish | pending | 45min |

## Key Decisions

- Real-time aggregation over materialized views (simpler, sufficient for current scale)
- Redis cache TTL 5 min with ±30s jitter (prevent cache stampede)
- **Redis DI**: Dedicated IoRedis provider in LeaderboardModule (not coupled to BullMQ)
- Clerk batch API for user identity, cached 1 hour
- Min 3 submissions threshold for eligibility
- **Denormalization**: Migration script backfills `task` field into all `grading_results`; new writes include it. No $lookup needed.
- **Most Improved**: Only show improvement >= 0 (exclude band decreases). Logic: last submission band - first submission band in window. Accepted gaming trade-off.
- **Tiebreaker**: Same value → higher totalSubmissions wins
- **Rate limiting**: ThrottleGuard by IP on public endpoint. Cap skip ≤ 200, limit ≤ 20.
- **Most Active quality gate**: Only count submissions with overallBand >= 4.0
- **Cache user rank**: Current user rank cached separately (same TTL)
- **Backfill**: Batch 500, ordered:false, idempotent filter `{task: {$exists: false}}`

## Dependencies

- Redis (already configured for queue/quota)
- Clerk SDK (already in auth guard)
- MongoDB aggregation framework
