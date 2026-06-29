---
phase: 2
title: "Refactor Grading to Hybrid Sync/Async"
status: pending
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: Refactor Grading to Hybrid Sync/Async

## Overview

Build `ThrottleGuard` + `TierAwareQuotaGuard` infrastructure. Since no payment system exists yet, ALL users default to free tier (QuotaGuard, hard limit 3/day). ThrottleGuard code is ready but only activates when `user.tier === "student"` (future payment integration). Also add IP-based rate limit on account creation to prevent multi-account abuse (RT-1). Deploy BE + FE simultaneously.

## Requirements

- Functional: requests under instantLimit → sync as today; above → enqueue job and return `{ status: "queued", jobId }`; above dailySoftCap → 429 reject
- Non-functional: zero UX change for users under threshold; free-tier users unchanged (QuotaGuard still applies); BE + FE deploy together (no backward-compat needed)

## Architecture

```
POST /grading
  → AuthGuard
  → TierAwareQuotaGuard:
      lookup user.tier (default: "free" for ALL users until payment exists)
      "free" → delegate to QuotaGuard (existing, hard limit 3/day)
      "student" → delegate to ThrottleGuard:
          count ≤ instantLimit → set req.throttleMode = "instant"
          instantLimit < count ≤ dailySoftCap → set req.throttleMode = "queued"
          count > dailySoftCap → throw 429
  → GradingController:
      if "instant" or free-tier pass → GradingService.gradeEssay() → { status: "completed", result }
      if "queued" → add job to BullMQ → { status: "queued", jobId, estimatedWaitMinutes }

Note: Until payment integration, ThrottleGuard path is unreachable.
      Build it now so it's ready when subscriptions launch.
```

## Related Code Files

- Create: `apps/api/src/throttle/throttle.guard.ts`
- Create: `apps/api/src/throttle/throttle.module.ts`
- Modify: `apps/api/src/grading/grading.controller.ts` (envelope response, queue dispatch)
- Modify: `apps/api/src/grading/grading.module.ts` (import throttle + queue modules)
- Modify: `packages/contracts/src/grading-contracts.ts` (add `GradingSubmitResponse` envelope)
- Keep: `apps/api/src/quota/quota.guard.ts` (still used for free-tier users)

## Implementation Steps

1. Add envelope types to contracts:
   ```ts
   export const gradingSubmitResponseSchema = z.discriminatedUnion('status', [
     z.object({ status: z.literal('completed'), result: gradingResponseSchema }),
     z.object({ status: z.literal('queued'), jobId: z.string(), estimatedWaitMinutes: z.number() }),
     z.object({ status: z.literal('rejected'), code: z.literal('DAILY_LIMIT_REACHED'), resetAt: z.string() }),
   ])
   ```
2. Create `ThrottleGuard`:
   - Inject `ThrottleConfigService` + quota counting logic (reuse MongoDB `user_daily_quotas`)
   - Increment count atomically (same pattern as current `QuotaService.reserveSlot`)
   - Set `request.throttleMode` and `request.throttleConfig` on the request object
3. Create `ThrottleModule`:
   - Provide `ThrottleGuard`, import `ThrottleConfigModule`
4. Refactor `GradingController`:
   - Use composite guard: `@UseGuards(AuthGuard, TierAwareQuotaGuard)` — a guard that delegates to QuotaGuard (free) or ThrottleGuard (paid) based on user tier
   - Branch on `request.throttleMode`:
     - `"instant"` → existing `gradingService.gradeEssay()` wrapped in `{ status: "completed", result }`
     - `"queued"` → `gradingQueue.add('grade', { request, userId }, { delay: cooldownMinutes * 60000 })` → return `{ status: "queued", jobId, estimatedWaitMinutes }`
5. Keep `QuotaService` intact for `releaseSlot` on failed validation (backward compat)
6. Add IP-based rate limit on signup (RT-1 mitigation):
   - Use `@nestjs/throttler` on Clerk webhook or registration endpoint
   - Limit: max 3 accounts/IP/day
   - Prevents multi-account free-tier abuse
7. Tier resolution: `TierAwareQuotaGuard` reads `user.tier` from MongoDB user doc (default: `"free"`)
   - Until payment integration: always returns `"free"` → QuotaGuard path
   - When subscriptions launch: update user doc `tier: "student"` → ThrottleGuard path
8. Typecheck

## Success Criteria

- [ ] Requests under instantLimit return `{ status: "completed", result: <GradingResponse> }`
- [ ] Requests above instantLimit return `{ status: "queued", jobId, estimatedWaitMinutes: 3 }`
- [ ] Requests above dailySoftCap return 429 with `{ status: "rejected", code, resetAt }`
- [ ] ThrottleGuard reads config from ThrottleConfigService (cached)
- [ ] Typecheck passes

## Risk Assessment

- Breaking FE: mitigated — BE + FE deploy simultaneously
- Race condition on count increment: use MongoDB `findOneAndUpdate` with `$lt` (same pattern as existing QuotaService)
- Tier detection: resolved — default `"free"` for all users until payment integration. Field: `user.tier` in MongoDB user doc.
- Multi-account abuse (RT-1): mitigated by IP rate limit on account creation (3/IP/day)
