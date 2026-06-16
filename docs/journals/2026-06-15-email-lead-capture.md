# Email Lead Capture Feature — Full-Stack Implementation

**Date**: 2026-06-15 11:40
**Severity**: Low
**Component**: Authentication flow, Lead generation
**Status**: Shipped

## What Happened

Shipped full-stack email lead capture for unauthenticated visitors. API endpoint with MongoDB deduplication, React hooks + modals triggering at two key moments (post-grading + quota-blocked), i18n support (en/vi).

## Technical Details

**API:** `POST /email-leads` — public, rate-limited, upserts on email with `$setOnInsert`/`$addToSet`/`$inc` for atomic dedup + source tracking. Zod validates email format + source enum (`post_grading`, `quota_blocked`). Unique index prevents duplicates at DB layer.

**Web:** `useEmailCapture` hook reads Clerk auth state + localStorage flag (`wb_email_captured`) to compute visibility. `EmailCaptureModal` auto-opens after 3s on grading results (unauthenticated only). `EmailCaptureInline` sits below upgrade CTA on quota-blocked view (non-subscribers). Shared localStorage key ensures consistency.

**Bug fixed:** `localStorage.setItem` fired on failed responses — gated to `res.ok` only. Added timer cleanup on modal close to prevent stacking.

## What We Tried

Initially considered `@Public()` decorator but realized `AuthGuard` isn't global `APP_GUARD` — omitting `@UseGuards` is cleaner and sufficient.

## Root Cause Analysis

No issues. Design was straightforward: public endpoint for guest capture, client-side gate on localStorage + auth state, two UI entry points matching user friction moments.

## Lessons Learned

- Skipping abstraction layers (`api-client.ts`) for fire-and-forget unauthenticated calls keeps code lean. Document this as low-priority tech debt if pattern scales.
- Atomic MongoDB operations (`$setOnInsert`, `$addToSet`) eliminate race conditions on dedup — simpler than app-layer locking.

## Next Steps

- Monitor email list growth + source distribution in analytics
- Consider consolidating fetch calls through `api-client` if rate-limit bypass becomes a concern
