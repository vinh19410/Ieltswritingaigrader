---
phase: 1
title: "Codebase Audit"
status: pending
effort: "S"
---

# Phase 1: Codebase Audit

## Overview

Document all files that reference BullMQ/Redis. This phase is informational — no code changes.

## Files Involved

**API — BullMQ consumers (delete or rewrite):**
- `apps/api/src/queue/queue.module.ts` — BullModule root + 3 queue registrations → **delete**
- `apps/api/src/scheduler/scheduler.module.ts` — registers repeatable jobs → **rewrite**
- `apps/api/src/scheduler/processors/expire-orders.processor.ts` — BullMQ Worker → **rewrite**
- `apps/api/src/scheduler/processors/subscription-lifecycle.processor.ts` — BullMQ Worker → **rewrite**
- `apps/api/src/grading/grading-job.processor.ts` — BullMQ Worker → **delete**
- `apps/api/src/grading/grading-job.controller.ts` — job polling endpoint → **delete**
- `apps/api/src/grading/grading-job.service.ts` — MongoDB grading_jobs CRUD → **delete**
- `apps/api/src/grading/grading.controller.ts` — `throttleMode === 'queued'` branch → **simplify**
- `apps/api/src/grading/grading.module.ts` — imports QueueModule, provides Processor/JobService → **simplify**
- `apps/api/src/app.module.ts` — imports QueueModule → **remove import**

**Frontend — polling logic (delete):**
- `apps/web/src/app/api-client.ts` — `pollGradingJob()`, queued response handling
- `apps/web/src/app/app-flow-store.ts` — `startPolling`, `gradingJobId`, `gradingPolling` state
- `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` — polling trigger
- `apps/web/src/routes/_app/results.tsx` — may use job status

## Success Criteria

- [ ] All BullMQ/Redis references catalogued
