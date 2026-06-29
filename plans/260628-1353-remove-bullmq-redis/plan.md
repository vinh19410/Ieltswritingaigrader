---
title: "Remove BullMQ and Redis dependency"
description: "Replace BullMQ scheduler with @nestjs/schedule, remove grading queue in favor of sync-only grading, eliminate Redis entirely"
status: pending
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-28T06:57:16.995Z"
createdBy: "ck:plan"
source: skill
---

# Remove BullMQ and Redis dependency

## Overview

Redis is used only by BullMQ for two purposes:
1. **Scheduler** — 4 repeatable cron jobs via BullMQ queues
2. **Grading queue** — delayed job when `throttleMode === 'queued'` (rarely triggered, sync fallback already existed)

Replace both with zero-Redis alternatives already in the stack. No new infrastructure needed.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Codebase Audit](./phase-01-codebase-audit.md) | Done |
| 2 | [Replace Scheduler](./phase-02-replace-scheduler.md) | Done |
| 3 | [Remove Grading Queue](./phase-03-refactor-grading-queue.md) | Done |
| 4 | [Cleanup Dependencies](./phase-04-cleanup-dependencies.md) | Done |

## Key Decisions

- `@nestjs/schedule` replaces BullMQ repeatable jobs — same cron expressions, no Redis
- Grading always runs sync — `throttleMode === 'queued'` path removed
- `GradingJobController`, `GradingJobService`, `GradingJobProcessor` deleted
- Frontend polling logic removed
- `QueueModule` deleted, `@nestjs/bullmq` + `bullmq` uninstalled

## Dependencies

None — phases execute in order (2 → 3 → 4).
