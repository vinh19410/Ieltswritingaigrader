---
phase: 3
title: "Error Handling and Monitoring"
status: pending
priority: P1
effort: "1d"
dependencies: [1]
---

# Phase 3: Error Handling and Monitoring

<!-- Updated: Validation Session 1 - keep existing 25s OpenAI timeout, focus on retry + error response only -->
<!-- Updated: Red Team Session 1 - preserve ZodExceptionFilter, maintain health check compat, NODE_ENV dependency noted -->

## Overview

Add production error handling (API global exception filter that coexists with existing ZodExceptionFilter, web error boundaries, OpenAI retry logic), and basic monitoring (Sentry for error tracking, enhanced health check). OpenAI timeout already configured at 25s — this phase adds retry and graceful failure responses.

## Requirements

- Functional: API errors return consistent shape, web shows friendly error UI (not white screen), OpenAI failures degrade gracefully with retry
- Non-functional: Sentry captures unhandled exceptions within 5s, zero user-visible stack traces (requires `NODE_ENV=production` from Phase 1)

## Architecture

```
Web Error Boundary → Sentry Browser SDK → Sentry Dashboard
API Global Filter → Sentry Node SDK → Sentry Dashboard
                 → Structured JSON error response to client

Filter execution order (NestJS applies last-registered first):
  app.useGlobalFilters(new GlobalExceptionFilter(), new ZodExceptionFilter())
  → ZodExceptionFilter catches ZodError (specific)
  → GlobalExceptionFilter catches everything else (catch-all, re-throws ZodError)

OpenAI call (existing 25s timeout) → retry 1x on timeout/5xx → graceful failure response
MongoDB connection → health check endpoint → Render health probe
```

## Related Code Files

- Create: `apps/api/src/global-exception-filter.ts`
- Create: `apps/web/src/app/components/error-boundary-fallback.tsx`
- Modify: `apps/api/src/main.ts` (Sentry init, global filter registration order, health check)
- Modify: `apps/api/src/grading/grading.service.ts` (retry logic on OpenAI failure)
- Modify: `apps/web/src/main.tsx` (Sentry Browser init)
- Modify: `apps/web/src/routes/__root.tsx` (error boundary wrapper)
- Modify: `apps/api/src/app.controller.ts` (enhanced health check — backwards compatible)

## Implementation Steps

1. **Install Sentry SDKs**
   - API: `pnpm --filter @ielts-writing-ai-grader/api add @sentry/node`
   - Web: `pnpm --filter @ielts-writing-ai-grader/web add @sentry/react`

2. **API: Global exception filter (ZodExceptionFilter-safe)**
   - Create `global-exception-filter.ts`:
     - Use `@Catch()` (catch-all)
     - **Explicitly re-throw `ZodError` instances** so `ZodExceptionFilter` handles them
     - For non-Zod exceptions: return consistent JSON `{ ok: false, message: string, code: string }`
     - Strip stack traces when `NODE_ENV === 'production'`
     - Log to Sentry for 5xx errors
   - Register in `main.ts`: `app.useGlobalFilters(new GlobalExceptionFilter(), new ZodExceptionFilter())`
     - NestJS checks filters in reverse registration order: ZodExceptionFilter first (specific), then GlobalExceptionFilter (catch-all fallback)

3. **API: Sentry initialization**
   - Init Sentry in `main.ts` before app bootstrap (inside `bootstrap()` function)
   - DSN from env: `SENTRY_DSN` — **if undefined, Sentry silently disables (no crash)**
   - Set environment tag from `NODE_ENV`
   - Sample rate: 1.0 for errors, 0.1 for transactions

4. **API: OpenAI retry logic**
   - Existing timeout: 25s (already configured in `new OpenAI({ timeout: 25_000 })`)
   - Add retry: on timeout or 5xx from OpenAI, retry once
   - On final failure: return structured error response (not 500 with stack trace)
   - Log failure to Sentry with context (userId, questionId, attempt count)
   - Do NOT retry on 4xx or JSON parse errors

5. **API: Enhanced health check (backwards compatible)**
   - Modify `/health` to check MongoDB connectivity and return:
     ```json
     { "ok": true, "service": "ielts-writing-ai-grader-api", "mongo": "connected", "uptime": 123 }
     ```
   - **Maintains existing `ok: true` and `service` fields** for backwards compatibility
   - Render health probe checks HTTP 200 status

6. **Web: Sentry Browser initialization**
   - Init in `main.tsx` before React render
   - DSN from env: `VITE_SENTRY_DSN` — if undefined, Sentry silently disables
   - Attach user context from Clerk session (userId only, no PII)

7. **Web: Error boundary fallback**
   - Create `error-boundary-fallback.tsx`: friendly UI with "Đã xảy ra lỗi" + retry button
   - Wrap app in TanStack Router's `errorComponent` or React error boundary
   - Catch and display grading-specific errors (timeout, quota, generic) with appropriate Vietnamese messages

## Success Criteria

- [ ] API 500 errors return clean JSON (no stack traces when NODE_ENV=production)
- [ ] Zod validation errors still return detailed field-level error shape (not swallowed)
- [ ] Sentry receives error reports from both web and API
- [ ] OpenAI timeout triggers retry then returns user-friendly error (not crash)
- [ ] Web shows error boundary UI instead of white screen on unhandled errors
- [ ] /health endpoint returns `{ ok: true, ... }` with mongo status (backwards compatible)
- [ ] No PII (email, essay content) sent to Sentry
- [ ] Missing SENTRY_DSN gracefully disables Sentry (no crash)

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| Sentry free tier limit (5k events/month) | Sample transactions at 10%, only capture errors at 100% |
| Error boundary hides useful debug info | Include error ID + "liên hệ hỗ trợ" in fallback UI |
| OpenAI retry doubles cost on every failure | Only retry on timeout/5xx, not on 4xx or parse errors |
| Sentry SDK bundle size | Tree-shaking; @sentry/react adds ~15KB gzipped |
| Global filter swallows Zod errors | Explicitly re-throw ZodError; register filters in correct order |
