---
phase: 3
title: "Backend Tracking Module"
status: pending
priority: P1
effort: "3h"
dependencies: [1, 2]
---

# Phase 3: Backend Tracking Module

## Overview

Pre-computed progress stats module. Recomputes after each grading, serves from `user_progress_stats` collection. Core of the tracking feature.

## Requirements

- `GET /tracking/progress` — returns pre-computed stats (auth required)
- Stats recomputed after each successful grading via EventEmitter2
- Fallback: if no stats doc exists, compute on-the-fly (handles existing users)
- Cap bandHistory at 100 entries
- Use MongoDB projection to limit fetched fields during recompute

## Architecture

```
GradingService.gradeEssay() → emit 'grading.completed' event via EventEmitter2
                                        ↓
TrackingStatsService @OnEvent('grading.completed', { async: true }) → recompute(userId)
                                        ↓ (with per-user deduplication)
                              user_progress_stats collection
                                        ↓
TrackingController GET /tracking/progress → TrackingStatsService.getProgress(userId) → merge targetBand from UserSettingsService
```

<!-- Updated: Validation Session 1 - Event-based decoupling replaces direct injection -->
<!-- Updated: Red Team - Added projection, deduplication, async event, div-by-zero guard -->

## Related Code Files

- Create: `apps/api/src/tracking/tracking.module.ts`
- Create: `apps/api/src/tracking/tracking.controller.ts`
- Create: `apps/api/src/tracking/tracking-stats.service.ts`
- Modify: `apps/api/src/grading/grading.service.ts` (emit event after grade, NOT inject TrackingStatsService)
- Modify: `apps/api/src/app.module.ts` (import TrackingModule + EventEmitterModule)
- Modify: `apps/api/src/database/ensure-indexes.service.ts` (add user_progress_stats index)

## Implementation Steps

1. Install `@nestjs/event-emitter` (add to `apps/api/package.json`)
   - Note: `EventEmitterModule.forRoot()` is global by default — GradingModule needs no import changes.

2. Register `EventEmitterModule.forRoot()` in `app.module.ts`

3. Create `tracking-stats.service.ts`:
   - Inject `MONGO_DB`, `UserSettingsService`
   - Maintain `private recomputeInFlight = new Map<string, Promise<void>>()` for per-user deduplication
   - `@OnEvent('grading.completed', { async: true })` handler:
     - If userId already in `recomputeInFlight`, skip (deduplication)
     - Otherwise call `recompute(userId)` with simple try/catch (no retry — stale stats self-heal on next GET)
   - `recompute(userId: string)`:
     - Query `grading_results` with **projection** (only needed fields):
       ```ts
       db.collection('grading_results').find(
         { userId },
         { projection: { overallBand: 1, gradedAt: 1, 'errors.category': 1, 'errors.count': 1,
           'taskResponse.band': 1, 'coherenceCohesion.band': 1, 'lexicalResource.band': 1, 'grammaticalRange.band': 1 } }
       ).sort({ gradedAt: 1 }).toArray()
       ```
     - Compute:
       - `overallBand`: latest result's overallBand
       - `firstBand`: first result's overallBand
       - `bandImprovement`: overallBand - firstBand
       - `bandHistory`: array of `{ date: gradedAt.toISOString(), band: overallBand }` (last 100)
       - `totalSubmissions`: count
       - `errorBreakdown`: aggregate errors by category, sum counts, compute percentages. Count = number of GrammarError objects per category (not examples). Compute `trend`: compare count in last 3 submissions vs prior 3 — more = 'up', less = 'down', same = 'stable'
       - `totalErrors`: sum of all error counts across all results
       - `errorReduction`: `totalSubmissions < 2 ? 0 : ((firstHalfAvg - secondHalfAvg) / firstHalfAvg) * 100` clamped to [-100, 100]. If firstHalfAvg is 0, return 0.
       - `criteriaProgress`: for each criteria, extract `.band` from last 5 results: `result.taskResponse.band`, `result.coherenceCohesion.band`, `result.lexicalResource.band`, `result.grammaticalRange.band`
     - Upsert into `user_progress_stats` with `lastUpdatedAt: new Date()`
   - `getProgress(userId: string)`: → `TrackingProgressResponse`
     - Read from `user_progress_stats`
     - If not found, call `recompute(userId)` then read again (check deduplication map first)
     - Merge `targetBand` from UserSettingsService
     - Compute `targetProgress`: `targetBand && targetBand > 4 ? Math.min(((overallBand - 4) / (targetBand - 4)) * 100, 100) : 0`

4. Create `tracking.controller.ts`:
   - `@UseGuards(AuthGuard)` (from `../auth/auth.guard`)
   - `@UserId() userId: string` (from `../auth/user-id.decorator`) — NOT from request params
   - `GET /tracking/progress` → calls service.getProgress(userId)

5. Create `tracking.module.ts`:
   - Import `UserSettingsModule`
   - Provide `TrackingStatsService`

6. Modify `grading.service.ts`:
   - Inject `EventEmitter2`
   - After successful `grading_results` insert: `this.eventEmitter.emit('grading.completed', { userId })`
   - No import of TrackingModule needed — fully decoupled

7. Add index in `ensure-indexes.service.ts`:
   ```ts
   await db.collection('user_progress_stats').createIndex(
     { userId: 1 },
     { unique: true }
   );
   ```

## Risk Assessment

- Recompute performance: mitigated by projection (only fetch needed fields) and async event handling
- Concurrent recomputes: mitigated by per-user deduplication map
- Division by zero: guarded in targetProgress formula (targetBand > 4 check)
- errorReduction edge cases: returns 0 for < 2 submissions

## Success Criteria

- [ ] After grading an essay, `user_progress_stats` doc is created/updated
- [ ] `GET /tracking/progress` returns correct aggregated data matching grading_results
- [ ] New user with no submissions returns empty state (overallBand: null, totalSubmissions: 0)
- [ ] bandHistory capped at 100 entries
- [ ] targetBand from user_settings reflected in response
- [ ] targetProgress returns 0 when targetBand is 4.0 or null (no div-by-zero)
- [ ] errorReduction returns 0 for users with < 2 submissions
