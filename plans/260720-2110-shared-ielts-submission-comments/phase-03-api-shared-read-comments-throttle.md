---
phase: 3
title: "API shared read + comments + throttle"
status: pending
priority: P1
effort: "1d"
dependencies: [2]
---

# Phase 3: API shared read + comments + throttle

## Overview

Viewer-facing authenticated APIs for shared submission payload and top-level comments, with write throttle, privacy mapping, and cached rewrite inclusion without generation.

## Requirements

- Functional:
  - `GET /shared-submissions/:shareToken` — active share only; else 404
  - Response joins `essays` + `grading_results`; uses `getReplayableRewriteCache` for rewrite fields
  - **Must not** include owner user id, commenter ids, or `submissionId` on grading payload
  - `GET .../comments` — `page`/`limit` (default 20 max 20), reuse paginated response shape
  - `POST .../comments` — create with identityMode; public snapshots via **inline** Clerk `users.getUser` (never trust client). Clerk failure on public mode → 502/503 (no Anonymous snapshot).
  - `PATCH .../comments/:commentId` — author only
  - `DELETE .../comments/:commentId` — author only (owner of submission has **no** override) — **unit test mandatory**
  - Disabled or missing token → identical 404 message
  - Incomplete rewrite cache (`getReplayableRewriteCache` null) → omit rewrite fields (hide section); do not generate
- Non-functional:
  - AuthGuard on all routes
  - Tighter comment write limit keyed by **authenticated userId** (custom Throttler tracker or small guard). Global IP guard remains; **no** grading quota.
  - Public displayName never from email local-part (fullName || username || `Learner` only); avatar https only
  - Mapper allowlist-only (no spread of grading/essay docs)
  - Plain text only; no HTML accept path


## Architecture

### Data: `share_comments`

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | public id as hex string |
| `shareId` | ObjectId | FK to submission_shares |
| `commenterUserId` | string | authz only; never in response |
| `content` | string | trimmed |
| `identityMode` | public \| anonymous | |
| `displayName` / `avatarUrl` | optional | set only when public at write |
| `createdAt` / `updatedAt` | Date | |

### Mapper

- Reuse projection ideas from `SubmissionsService.findOne` but:
  - Drop `submissionId` from gradingResult
  - Drop any userId fields
  - Keep cached rewrite fields when `getReplayableRewriteCache` returns data
- `isMine` on comments: compare `commenterUserId` to request userId server-side

### Throttle

- Global `ThrottlerGuard` already APP_GUARD (`app.module.ts`). Existing escape hatch is `@SkipThrottle()` on payment webhooks only — no tighter write example yet.
- Add `@Throttle({ default: { limit: 10, ttl: 60000 } })` (or project-equivalent nestjs/throttler v5/v6 syntax) on comment POST/PATCH handlers for a tighter write limit.
- Do **not** reuse `TierAwareQuotaGuard` / `user_daily_quotas` grading credit path.

### Module wiring

- `SharedSubmissionsController` `@Controller('shared-submissions')`
- Register in `AppModule`

## Related Code Files

- Create/Modify: `apps/api/src/shared-submissions/shared-submissions.controller.ts`
- Modify: `apps/api/src/shared-submissions/shared-submissions.service.ts` (+ tests)
- Reference: `apps/api/src/submissions/submission-rewrite-cache.ts`
- Reference: `apps/api/src/grading/grading.controller.ts` rewrite endpoint (must remain owner-only; shared path never calls it)
- Modify: indexes for `share_comments` in `ensure-indexes.service.ts`

## Implementation Steps (TDD)

1. Tests: active share returns essay+grading without secrets/`submissionId`; disabled 404; missing 404.
2. Tests: rewrite fields present only when `getReplayableRewriteCache` non-null; incomplete cache omits rewrite; service does not invoke OpenAI/rewrite service.
3. Tests: comment create public/anonymous; list page/limit; public Clerk fail → error.
4. Tests: patch/delete forbidden for non-author including submission owner; author success.
5. Tests: empty/oversized content rejected.
6. Implement mapper + endpoints + optional `@Throttle`.
7. Run: `node --import tsx --test apps/api/src/shared-submissions/*.test.ts`

## Success Criteria

- [ ] All viewer endpoints AuthGuard-protected
- [ ] Privacy fields absent in serialized responses (assert in tests)
- [ ] Comment authz correct
- [ ] Page/limit pagination max 20
- [ ] Write path independent of grading quota
- [ ] Cached rewrite only; no generation side effects
- [ ] Cross-user comment authz covered by API unit tests

## Risk Assessment

- Accidental inclusion of `submissionId` re-enables client rewrite fetch → **contract + mapper tests**.
- Owner tries to moderate comments → explicit 403 tests.
- Token in URL logs via access logs — acceptable for beta; opaque still required.

## Tests / Validation

```bash
node --import tsx --test apps/api/src/shared-submissions/*.test.ts
pnpm --filter @writebuddy/api typecheck
```

<!-- Updated: Validation Session 1 - throttle pattern + test commands -->
