---
phase: 1
title: "Audit remaining Redis surface and lock the replacement contract"
status: pending
priority: P1
effort: "1-2h"
dependencies: []
---

# Phase 1: Audit remaining Redis surface and lock the replacement contract

## Overview

Freeze the exact removal boundary before touching runtime code. This phase inventories every active Redis dependency and documents the replacement contract so implementation stays scoped and does not reintroduce hidden runtime assumptions.

## Requirements

- Functional: enumerate every active Redis touchpoint in code, env examples, compose files, and docs.
- Functional: confirm replacement choices for payment signaling and leaderboard caching.
- Non-functional: keep the plan grounded in current single-process runtime assumptions only.

## Architecture

- Payment replacement contract: process-local **multi-listener** event delivery for order completion, preserving timeout, heartbeat, post-subscribe DB recheck, and client event `payment_confirmed`.
- Leaderboard replacement contract: process-local dual-TTL cache (fresh 300+jitter / stale 600 / identity 3600) preserving fresh/stale reads, rank sentinel `0`, and Clerk identity caching.
- Cleanup contract: once phases 2-3 land, no runtime code or required operator env should reference Redis; ops docs must note single-process SSE limitation.

<!-- Updated: Red Team Session 1 - align phase-01 contracts with accepted findings -->

## Related Code Files

- Modify: `plans/260727-1352-remove-redis-completely/plan.md`
- Modify: `plans/260727-1352-remove-redis-completely/phase-01-start.md`
- Review only: `apps/api/src/payment/payment-event.service.ts`
- Review only: `apps/api/src/leaderboard/leaderboard-cache.service.ts`
- Review only: `deploy/vps-docker-compose.yml`
- Review only: `docs/deployment-guide.md`

## Implementation Steps

1. Inventory remaining Redis usage in app code, runtime config, env examples, and docs.
2. Record the replacement boundaries that are explicitly in scope and out of scope.
3. Confirm the cleanup list for code, compose, dependency, and documentation removal.

## Success Criteria

- [x] Remaining Redis touchpoints are fully listed in the plan.
- [x] Payment and leaderboard replacement boundaries are explicit.
- [x] The plan states that multi-instance coordination is out of scope.

## Risk Assessment

The main risk is under-scoping cleanup and leaving an operational Redis dependency behind. Mitigation: repo-wide Redis scan before implementation and again after cleanup.
