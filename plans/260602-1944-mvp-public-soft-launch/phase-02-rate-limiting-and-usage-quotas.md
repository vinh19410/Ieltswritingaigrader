---
phase: 2
title: "Rate Limiting and Usage Quotas"
status: pending
priority: P1
effort: "1.5d"
dependencies: [1]
---

# Phase 2: Rate Limiting and Usage Quotas

<!-- Updated: Validation Session 1 - quota raised to 10/day per user -->
<!-- Updated: Red Team Session 1 - atomic check-and-increment, typed guard contract, 429 discrimination -->

## Overview

Protect against OpenAI cost abuse by implementing per-user daily grading quotas (10/day free tier) and global API rate limiting. Uses MongoDB for quota tracking with atomic check-and-increment to prevent race conditions.

## Requirements

- Functional: users limited to 10 grading submissions/day, clear error message when quota exceeded, admin can adjust limits via env
- Non-functional: quota check adds <50ms latency, no new infrastructure dependency (use MongoDB), **race-condition-proof** against concurrent requests

## Architecture

```
Request → AuthGuard → QuotaGuard (atomic check+increment) → GradingController
                         ↓
              MongoDB (user_daily_quotas collection)
              - userId, date, count
              - Atomic: findOneAndUpdate with $lt condition
              - TTL index for auto-cleanup (7 days)

On grading failure → quotaService.decrementUsage(userId) to refund slot
```

- `QuotaGuard`: NestJS guard that atomically reserves a quota slot BEFORE grading
- `ThrottlerGuard`: NestJS @nestjs/throttler for global IP-based rate limiting (60 req/min)
- Quota uses `findOneAndUpdate` with `{ count: { $lt: LIMIT } }` + `$inc` — single atomic operation prevents TOCTOU race

## Related Code Files

- Create: `apps/api/src/quota/quota.module.ts`
- Create: `apps/api/src/quota/quota.guard.ts`
- Create: `apps/api/src/quota/quota.service.ts`
- Create: `apps/api/src/quota/quota.constants.ts`
- Create: `apps/api/src/auth/authenticated-request.interface.ts` (shared typed interface)
- Modify: `apps/api/src/grading/grading.controller.ts` (replace `@UseGuards(AuthGuard)` with `@UseGuards(AuthGuard, QuotaGuard)` — single decorator)
- Modify: `apps/api/src/auth/auth.guard.ts` (use typed `AuthenticatedRequest` interface)
- Modify: `apps/api/src/app.module.ts` (add QuotaModule, ThrottlerModule)
- Modify: `apps/web/src/app/components/` (quota exceeded UI message)
- Modify: `packages/contracts/src/` (add quota error response schema)

## Implementation Steps

1. **Install @nestjs/throttler**
   - `pnpm --filter @ielts-writing-ai-grader/api add @nestjs/throttler`
   - Configure ThrottlerModule globally: 60 requests/minute per IP
   - **Custom exception factory** to return `{ ok: false, code: "RATE_LIMITED", message: "Too many requests" }` (distinct from quota exceeded)
   - Apply ThrottlerGuard globally in app.module

2. **Create shared typed interface**
   - Create `authenticated-request.interface.ts`:
     ```typescript
     export interface AuthenticatedRequest extends Request { userId: string; }
     ```
   - Update `AuthGuard` to use this interface instead of raw type assertion
   - `QuotaGuard` imports same interface for type-safe access

3. **Create quota module**
   - `quota.constants.ts`: `FREE_DAILY_GRADING_LIMIT = 10` (configurable via env `DAILY_GRADING_LIMIT`)
   - `quota.service.ts`:
     - `reserveSlot(userId: string): Promise<{ allowed: boolean; remaining: number; resetAt: Date }>`
       - **Atomic operation:** `findOneAndUpdate({ userId, date: todayUTC, count: { $lt: LIMIT } }, { $inc: { count: 1 }, $setOnInsert: { createdAt: new Date() } }, { upsert: true, returnDocument: 'after' })`
       - If result is null (no match = limit exceeded) → `allowed: false`
       - If result exists → `allowed: true, remaining: LIMIT - result.count`
     - `releaseSlot(userId: string): Promise<void>` — decrement on grading failure
     - Date key: `YYYY-MM-DD` in UTC
   - `quota.guard.ts`: NestJS CanActivate guard
     - Access userId via `(request as AuthenticatedRequest).userId`
     - Call `reserveSlot(userId)` — reserves atomically
     - If not allowed: throw 429 with `{ ok: false, code: "QUOTA_EXCEEDED", remaining: 0, resetAt }`
     - Set `X-RateLimit-Remaining` and `X-RateLimit-Reset` headers
   - `quota.module.ts`: exports QuotaService, provides QuotaGuard

4. **Apply QuotaGuard to grading endpoint**
   - **Replace** existing `@UseGuards(AuthGuard)` with `@UseGuards(AuthGuard, QuotaGuard)` in a **single decorator call** (NOT two separate decorators — NestJS uses last decorator)
   - On grading failure (catch in controller), call `quotaService.releaseSlot(userId)` to refund
   - On success: slot already reserved, no additional increment needed

5. **MongoDB TTL index for auto-cleanup**
   - Add TTL index on `createdAt` field (expire after 7 days)
   - Add compound index `{ userId: 1, date: 1 }` with unique constraint
   - Add index creation to `ensure-indexes.service.ts`

6. **Contract update for error responses**
   - Add `quotaExceededResponseSchema`: `{ ok: false, code: "QUOTA_EXCEEDED", remaining: 0, resetAt: string }`
   - Add `rateLimitedResponseSchema`: `{ ok: false, code: "RATE_LIMITED", message: string }`
   - Web can discriminate 429 responses by `code` field

7. **Web UI: quota exceeded state**
   - Catch 429 response in grading mutation error handler
   - Parse response body `code` field:
     - `QUOTA_EXCEEDED` → "Bạn đã hết lượt chấm bài hôm nay (10/10). Quay lại vào ngày mai!"
     - `RATE_LIMITED` → "Vui lòng đợi một chút trước khi gửi lại."
   - Display remaining count in submit page header (optional enhancement)

8. **Environment configuration**
   - `DAILY_GRADING_LIMIT`: number, default 10
   - `THROTTLE_TTL`: milliseconds, default 60000
   - `THROTTLE_LIMIT`: number, default 60

## Success Criteria

- [ ] 11th grading request in a day returns 429 with `code: "QUOTA_EXCEEDED"`
- [ ] 10 concurrent requests from same user: only 10 succeed (atomic enforcement)
- [ ] Quota resets at midnight UTC
- [ ] Old quota records auto-deleted after 7 days
- [ ] Global rate limit blocks >60 req/min from single IP with `code: "RATE_LIMITED"`
- [ ] Web shows correct message for quota vs rate limit
- [ ] Failed grading refunds the quota slot
- [ ] Guards use shared `AuthenticatedRequest` interface (no untyped casts)

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| ~~MongoDB counter race condition~~ | Atomic `findOneAndUpdate` with `$lt` condition — single operation |
| User confusion about quota reset time | Show reset time in UI and response headers |
| Throttler blocks legitimate use | 60/min is generous; monitor and adjust |
| Quota bypass via multiple accounts | Acceptable risk for free tier; IP throttle is backstop |
| Grading failure doesn't refund slot | Controller catch block calls `releaseSlot` on failure |
| 10/day × $0.05 = $0.50/user/day max | Atomic enforcement prevents burst bypass |
