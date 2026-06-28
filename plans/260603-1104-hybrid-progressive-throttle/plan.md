---
title: "Hybrid Progressive Throttle for Grading"
description: "Replace hard daily quota with progressive throttle: instant grading under threshold, BullMQ-delayed queue above threshold, hard reject at soft cap. Config stored in MongoDB for runtime tuning."
status: pending
priority: P1
branch: "main"
tags: [quota, bullmq, redis, cost-control, anti-spam]
blockedBy: []
blocks: []
created: "2026-06-03T04:23:06.740Z"
createdBy: "ck:plan"
source: skill
---

# Hybrid Progressive Throttle for Grading

## Overview

Replace the current hard daily quota (`FREE_DAILY_GRADING_LIMIT = 3`) with a 3-tier progressive system:

1. **Instant** (count ≤ instantLimit): sync grading, same as current behavior
2. **Queued** (instantLimit < count ≤ dailySoftCap): delayed via BullMQ, FE polls for result
3. **Rejected** (count > dailySoftCap): hard stop until reset

Config lives in MongoDB `throttle_config` collection — adjustable at runtime without deploy. BullMQ + Redis handles delayed job processing.

## Context

- Brainstorm: `plans/reports/brainstorm-260603-1104-hybrid-progressive-throttle-report.md`
- Current quota: `apps/api/src/quota/` (daily count in MongoDB, guard pattern)
- Grading: `apps/api/src/grading/` (sync OpenAI call, ~$0.004/request with gpt-4.1-mini)
- FE grading: `apps/web/src/app/api-client.ts` (`submitForGrading`)
- Contracts: `packages/contracts/src/grading-contracts.ts`

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Setup BullMQ + Redis + Throttle Config](./phase-01-setup-bullmq-redis-throttle-config.md) | Pending | 3h |
| 2 | [Refactor Grading to Hybrid Sync/Async](./phase-02-refactor-grading-to-hybrid-sync-async.md) | Pending | 4h |
| 3 | [Add Grading Job Worker + Poll Endpoint](./phase-03-add-grading-job-worker-poll-endpoint.md) | Pending | 3h |
| 4 | [Update Frontend Polling + Queued State](./phase-04-update-frontend-polling-queued-state.md) | Pending | 3h |
| 5 | [Integration Testing + Config Tuning](./phase-05-integration-testing-config-tuning.md) | Pending | 2h |

## Key Decisions

- **BullMQ over agenda**: `@nestjs/bullmq` is the official NestJS queue integration
- **MongoDB config over env vars**: runtime tuning without deploy; single config doc (YAGNI — no multi-tier)
- **Hybrid over full-async**: 99% of real users get instant response; only spammers wait
- **Response shape change**: wrap current `GradingResponse` in `{ status, result? }` envelope
- **QuotaGuard coexistence**: free tier keeps hard limit 3/day via existing QuotaGuard; ThrottleGuard only for paid (Student) tier
- **Deploy strategy**: BE + FE deploy simultaneously — no backward-compat shim needed
- **Redis fallback**: instant path unaffected by Redis outage; queued requests get 503 graceful reject

## Dependencies

- Redis (Upstash for prod, Docker for local dev)
- `@nestjs/bullmq` + `bullmq` packages
- No cross-plan dependencies detected

## Red Team Findings (Resolved)

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| RT-1 | CRITICAL | Multi-account bypass | IP rate limit on signup (3/IP/day) — added to Phase 2 |
| RT-2 | HIGH | Tier detection undefined | Default "free" for all users; ThrottleGuard only when payment exists |
| RT-3 | MEDIUM | jobId enumeration | Accepted — userId check sufficient |
| RT-4 | MEDIUM | Poll endpoint DDoS | 6 req/min/user rate limit — added to Phase 3 |
| RT-5 | LOW | Queue add failure orphans | Try-catch with fallback — added to Phase 3 |
| RT-6 | LOW | Duplicate essay spam | Deferred — future cached-result enhancement |
