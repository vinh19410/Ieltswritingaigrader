---
phase: 3
title: "Add Grading Job Worker + Poll Endpoint"
status: pending
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 3: Add Grading Job Worker + Poll Endpoint

## Overview

Create BullMQ worker that processes delayed grading jobs (calls OpenAI, saves result to MongoDB) and a `GET /grading/:jobId` endpoint for FE to poll status/result.

## Requirements

- Functional: worker picks up delayed job → calls `GradingService.gradeEssay()` → saves result to `grading_jobs` collection; poll endpoint returns job status + result when ready
- Non-functional: worker handles failures gracefully (retry once, log to ai_usage_log); poll endpoint is lightweight (no AI call)

## Architecture

```
BullMQ Worker (grading queue)
  → job fires after delay
  → GradingService.gradeEssay(request, userId)
  → save result to `grading_jobs` collection with status "completed"
  → on failure: mark status "failed", log error

GET /grading/:jobId
  → lookup `grading_jobs` by jobId
  → return { status: "processing" | "completed" | "failed", result? }
```

## Related Code Files

- Create: `apps/api/src/grading/grading-job.processor.ts`
- Create: `apps/api/src/grading/grading-job.controller.ts`
- Modify: `apps/api/src/grading/grading.module.ts` (register processor + job controller)

## Implementation Steps

1. Create MongoDB collection schema for `grading_jobs`:
   ```ts
   {
     _id: ObjectId,          // used as jobId
     userId: string,
     request: GradingRequest,
     status: "pending" | "processing" | "completed" | "failed",
     result?: GradingResponse,
     error?: string,
     createdAt: Date,
     processedAt?: Date,
   }
   ```
2. In `GradingController` (from Phase 2), when queueing:
   - Insert doc into `grading_jobs` with `status: "pending"`
   - Use inserted `_id.toHexString()` as `jobId` in BullMQ job data and response
   - Wrap `queue.add()` in try-catch (RT-5): on failure, mark job as "failed" immediately and return `{ status: "completed", result }` via sync fallback OR return error to user
3. Create `grading-job.processor.ts`:
   - `@Processor('grading')` decorator
   - `@Process('grade')` handler:
     - Update job doc to `status: "processing"`
     - Call `GradingService.gradeEssay()`
     - Update job doc to `status: "completed"`, store `result`
     - On error: update to `status: "failed"`, store error message
   - Configure: `attempts: 2`, `backoff: { type: 'exponential', delay: 5000 }`
4. Create `grading-job.controller.ts`:
   - `GET /grading/:jobId` with `@UseGuards(AuthGuard)` + `@Throttle({ default: { limit: 6, ttl: 60000 } })` (RT-4: 6 req/min/user)
   - Lookup `grading_jobs` by `_id` + verify `userId` matches
   - Return based on status:
     - `"pending"` | `"processing"` → `{ status: "processing" }`
     - `"completed"` → `{ status: "completed", result }`
     - `"failed"` → `{ status: "failed", error: "Chấm bài thất bại, vui lòng thử lại" }`
5. Add TTL index on `grading_jobs.createdAt` (expire after 24h — results are also in `grading_results`)
6. Typecheck

## Success Criteria

- [ ] Delayed job executes after configured cooldownMinutes
- [ ] Job result saved to `grading_jobs` collection
- [ ] `GET /grading/:jobId` returns correct status transitions
- [ ] Failed jobs marked as "failed" with error (not stuck in "processing")
- [ ] User can only poll their own jobs (userId check)
- [ ] Typecheck passes

## Risk Assessment

- Worker crashes mid-job: BullMQ retry handles this (attempts: 2)
- Redis disconnection: instant path unaffected; queued requests return 503 "Service temporarily unavailable, please try again" — ThrottleGuard catches Redis connection error and rejects queue path gracefully
- Poll endpoint DoS: lightweight MongoDB read, no AI cost; rate-limit with existing `@nestjs/throttler`
- Stale "processing" jobs: add cleanup cron (mark jobs stuck >10min as "failed")
