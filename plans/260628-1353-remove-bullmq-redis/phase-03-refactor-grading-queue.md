---
phase: 3
title: "Remove Grading Queue"
status: pending
effort: "M"
dependencies: [2]
---

# Phase 3: Remove Grading Queue

## Overview

Remove the `throttleMode === 'queued'` path from `GradingController`, delete all grading job infrastructure (`GradingJobService`, `GradingJobProcessor`, `GradingJobController`), and remove corresponding frontend polling code.

The `queued` path was already falling back to sync on queue failure. Making sync the only path simplifies the code without changing UX for the vast majority of users (free tier users who hit the queued throttle path will now get instant results instead of a delayed job).

## Files to Modify

**API — delete:**
- `apps/api/src/grading/grading-job.processor.ts`
- `apps/api/src/grading/grading-job.controller.ts`
- `apps/api/src/grading/grading-job.service.ts`

**API — simplify:**
- `apps/api/src/grading/grading.controller.ts` — remove `@InjectQueue`, `GradingJobService`, queued branch
- `apps/api/src/grading/grading.module.ts` — remove `QueueModule`, `GradingJobService`, `GradingJobProcessor`
- `apps/api/src/throttle/throttle.guard.ts` — remove `queued` branch; all users under `dailySoftCap` get `throttleMode = 'instant'`; remove `throttleConfig` attachment
- `apps/api/src/throttle-config/throttle-config.service.ts` — remove `instantLimit` and `cooldownMinutes` from `ThrottleConfig` interface, defaults, and DB mapping

**Contracts — simplify:**
- `packages/contracts/src/grading-contracts.ts` — remove `queued` variant from `gradingSubmitResponseSchema` discriminated union; schema becomes `z.object({ status: z.literal('completed'), result: gradingResponseSchema })`

**Frontend — simplify:**
- `apps/web/src/app/api-client.ts` — remove `pollGradingJob()`, simplify `submitGrading()` return type
- `apps/web/src/app/app-flow-store.ts` — remove `gradingJobId`, `gradingPolling`, `startPolling`
- `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` — remove polling trigger, handle only `completed` status
- `apps/web/src/routes/_app/results.tsx` — remove any job-status branching if present

## Implementation Steps

### API

1. Delete `grading-job.processor.ts`, `grading-job.controller.ts`, `grading-job.service.ts`.

2. Simplify `grading.controller.ts` — remove all queued logic:
   ```ts
   @Post('grading')
   @HttpCode(HttpStatus.OK)
   @UseGuards(AuthGuard, TierAwareQuotaGuard)
   async submitGrading(
     @Body() body: unknown,
     @UserId() userId: string,
   ): Promise<GradingSubmitResponse> {
     const parsed = gradingRequestSchema.safeParse(body);
     if (!parsed.success) {
       await this.quotaService.releaseSlot(userId);
       throw new BadRequestException({ ok: false, message: 'Invalid grading request', issues: parsed.error.flatten() });
     }
     try {
       const result = await this.gradingService.gradeEssay(parsed.data, userId);
       return { status: 'completed', result };
     } catch (err) {
       await this.quotaService.releaseSlot(userId);
       throw err;
     }
   }
   ```
   Remove: `@InjectQueue`, `Queue` import, `GradingJobService` constructor param, `throttleMode` cast.

3. Simplify `grading.module.ts`:
   - Remove `QueueModule` from imports
   - Remove `GradingJobService`, `GradingJobProcessor` from providers/exports
   - Remove `GradingJobController` from controllers

4. Simplify `throttle.guard.ts` — remove `queued` branch entirely:
   ```ts
   if (currentCount < config.dailySoftCap) {
     (request as any).throttleMode = 'instant';
   } else {
     // dailySoftCap reached — hard reject (already handled above by dailySoftCap check)
     // This branch is now unreachable; throttleMode is always 'instant' for passing requests
   }
   ```
   In practice: remove the `if/else` — all passing requests set `throttleMode = 'instant'`. Remove `throttleConfig` attachment.

5. Simplify `throttle-config.service.ts`:
   - Remove `instantLimit` and `cooldownMinutes` from `ThrottleConfig` interface
   - Remove from `DEFAULT_CONFIG`
   - Remove from DB document mapping in `getConfig()`

6. Update `packages/contracts/src/grading-contracts.ts`:
   - Remove `queued` variant from `gradingSubmitResponseSchema`
   - Final schema: `z.object({ status: z.literal('completed'), result: gradingResponseSchema })`

### Frontend

4. In `api-client.ts`:
   - Remove `pollGradingJob()` function
   - Simplify `submitGrading()` — response is always `{ status: 'completed', result }`, remove `queued` branch

5. In `app-flow-store.ts`:
   - Remove `gradingJobId`, `gradingPolling` state fields
   - Remove `startPolling` action

6. In `submit.$questionId.tsx`:
   - Remove polling interval/effect
   - Handle `submitGrading` result directly as completed

7. In `results.tsx`:
   - Remove any conditional rendering based on `status === 'queued'` or `status === 'processing'`

## Success Criteria

- [ ] `grading-job.processor.ts`, `grading-job.controller.ts`, `grading-job.service.ts` deleted
- [ ] `grading.controller.ts` has no BullMQ imports, no `queued` branch
- [ ] `grading.module.ts` imports no `QueueModule`
- [ ] `throttle.guard.ts` sets only `throttleMode = 'instant'`; no `queued` branch
- [ ] `throttle-config.service.ts` has no `instantLimit` or `cooldownMinutes` fields
- [ ] `grading-contracts.ts` `gradingSubmitResponseSchema` has no `queued` variant
- [ ] Frontend `pollGradingJob` removed
- [ ] Frontend submit flow handles only `completed` status
- [ ] TypeScript compiles without errors

## Risk Assessment

Low. The `queued` path had a sync fallback already. All users passing the daily cap check now grade instantly — better UX. Contracts change is breaking but contained: only `api` and `web` consume `GradingSubmitResponse`, both updated in this phase.
