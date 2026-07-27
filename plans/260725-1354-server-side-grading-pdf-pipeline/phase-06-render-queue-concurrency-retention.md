---
phase: 6
title: "Post-grade PDF job queue + retention"
status: pending
priority: P1
effort: "1d"
dependencies: [3]
---

# Phase 6: Post-grade PDF job queue + retention

## Overview

Enqueue PDF generate **immediately after successful grading** (single + Full Test). Mongo job state machine + schedule poller; never block grading HTTP on the render. R2 TTL/retention cleanup.

## Requirements

- Functional: on grade success → insert `grading_pdf_jobs` `queued` with scope ids
- Functional: poller claims jobs, calls ensure, marks `ready|failed`, retry ≤2
- Functional: email/download still `ensure-if-missing` if job lagging
- Non-functional: 1–2 concurrent renders so PDF CPU cannot starve request handling; retention default 90d

## Architecture

```text
gradeEssay / full-test success
  → fire-and-forget enqueuePdfJob(scope)  // after response path safe: don't await in request
schedule every N s OR EventEmitter kick
  → claim queued job
  → GradingPdfArtifactService.ensure
  → ready | failed + backoff
cron daily: delete expired artifacts + R2 objects
```

Prefer enqueue after DB commit; use `setImmediate`/queue microtask so HTTP returns first.

**Full Test:** do **not** enqueue inside `GradingService.gradeEssay` (called twice per Full Test at `grading.controller.ts:265,282`). Enqueue once from Full Test success path after `full_test_sessions` insert; single-task enqueue from single grading controller/service success only.

## Related Code Files

- Create: `grading-pdf-job.service.ts`, hook from `grading.service.ts` / full-test controller
- Modify: schedule module
- Modify: email/download ensure already handles miss
- Tests: enqueue on grade; concurrency; failed retry; grading latency not increased materially

## Implementation Steps

1. Job collection + indexes `{ status, nextRunAt }`, unique scope+version when ready.
2. Hook single + Full Test success paths.
3. Poller + claim with `findOneAndUpdate`.
4. Retention cleanup using `expiresAt`.
5. Metrics/logs: queue depth, render ms, failureCode.

## Success Criteria

- [ ] Grade HTTP does not wait on the PDF render.
- [ ] Within reasonable window, artifact ready without user action.
- [ ] Expired objects removed by cleanup.

## Risk Assessment

- Double enqueue — unique job key / idempotent ensure.
- Full Test partial — enqueue when session persisted with ≥1 graded task.

## Security Considerations

- Jobs carry only ids, not essay text in logs.
