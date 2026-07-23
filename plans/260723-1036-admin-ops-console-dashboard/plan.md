---
title: "Admin Ops Console Dashboard"
description: "Admin Ops Console v1: allowlist AdminGuard, harden GET /admin/usage-stats, GET /admin/me, paginated feedback inbox, separate /admin web shell for Usage/Cost + Feedback."
status: completed
priority: P1
effort: "2-3d"
tags: [feature, admin, security, allowlist, usage-stats, feedback, nestjs, tanstack]
created: 2026-07-23
source_issue: "https://github.com/vinh19410/Ieltswritingaigrader/issues/66"
branch: "feat/issue-66-admin-ops-console"
ship_mode: beta
route: feature
---

# Admin Ops Console Dashboard

## Overview

Issue #66 (accepted brainstorm): build **Admin Ops Console** for operators — not student home.

V1 delivers:

1. **Fail-closed admin allowlist** (`ADMIN_USER_IDS` CSV of Clerk user ids)
2. **`AdminGuard`** on every `/admin/*` API (closes hole: `GET /admin/usage-stats` is currently any signed-in user)
3. **`GET /admin/me`** for client nav gate
4. **Usage/Cost dashboard** UI reusing existing stats aggregation
5. **Feedback inbox** paginated list from Mongo `feedback` collection
6. **Separate `/admin` web shell** (student shell/nav unchanged; post-login still `/questions`)

## Source of truth

- GitHub issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/66
- Brainstorm: issue body (status accepted) + `plans/reports/brainstorm-260723-admin-ops-console-dashboard-report.md` (if present on branch)

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | AdminGuard + allowlist config; attach to all `/admin/*` | P1 |
| 2 | `GET /admin/me` for client gate | P1 |
| 3 | Paginated `GET /admin/feedback` + shared list contracts | P1 |
| 4 | Web `/admin` shell: Usage/Cost + Feedback inbox (plain text) | P1 |
| 5 | Document `ADMIN_USER_IDS` for deploy/ops | P1 |

## Constraints (non-negotiable)

- Admin identity = env allowlist only (not Clerk roles / publicMetadata)
- Fail-closed: empty/missing allowlist → no admins
- API is source of truth; client gate is UX only
- Separate admin routes/shell from student app shell
- Reuse NestJS, Clerk JWT, TanStack Router/Query, `@writebuddy/contracts`, MongoDB, shadcn
- Reuse `AiUsageStatsService` + existing `UsageStatsResponse`
- Feedback messages: **plain text only** (no `dangerouslySetInnerHTML`)
- Do not change student post-login default (`/` → `/questions`)
- No student practice hub redesign

## Non-goals

- Student dashboard / practice hub
- Clerk metadata roles
- Feedback reply, status machine, notifications, delete, CSV export
- Question publish CMS, payment/leads admin, B2B classroom
- Landing/marketing redesign

## Architecture

```text
Clerk JWT → AuthGuard → AdminGuard(ADMIN_USER_IDS Set) → /admin/*
  ├─ GET /admin/me              200 { ok: true } | 403
  ├─ GET /admin/usage-stats     existing service (must gain AdminGuard)
  └─ GET /admin/feedback        new paginated list

Web:
  routes/_admin layout (auth + AdminGate + AdminShell)
  /admin              → Usage/Cost
  /admin/feedback     → Inbox table (plain text message)
```

### Auth model (locked)

- `ADMIN_USER_IDS=user_xxx,user_yyy` (CSV, trim whitespace, ignore empty tokens)
- Membership check on `request.userId` after `AuthGuard`
- Empty/missing → fail-closed 403 for all admin routes

### Client gate (KISS)

- Do **not** embed allowlist in browser
- `GET /admin/me` → 200 admin / 403 non-admin
- Non-admin hitting `/admin/*` → redirect student home (`/questions`)
- Optional subtle admin entry only when `me` succeeds (not primary student sidebar item)

### Feedback list fields (v1)

| Field | Source |
| --- | --- |
| id | Mongo `_id` string |
| userId | document |
| type | bug \| improvement \| grading_experience \| other |
| message | plain text |
| allowContact | boolean |
| context.path / locale / appVersion | optional |
| createdAt | ISO string in response |

Pagination: reuse submissions pattern — `page`, `limit` (default 20, max 50), `total`, `totalPages`; sort `createdAt` desc.

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [AdminGuard allowlist + harden usage-stats](./phase-01-admin-guard-allowlist-usage-stats.md) | Pending | — |
| 2 | [Admin me + Feedback list API](./phase-02-admin-me-feedback-list-api.md) | Pending | 1 |
| 3 | [Web admin shell Usage + Feedback UI](./phase-03-web-admin-shell-usage-and-feedback-ui.md) | Pending | 2 |
| 4 | [Deploy docs ADMIN_USER_IDS](./phase-04-deploy-docs-admin-user-ids.md) | Pending | 1 |

Phase 4 may run after phase 1 (docs only) but must ship with the feature PR.

## TDD strategy

1. **Guard unit tests first** — allow/deny/empty allowlist/missing userId
2. **Contracts** — feedback list query/response schemas valid/invalid
3. **Service tests** — feedback list pagination + sort; map `_id` → id
4. **Controller tests** (or integration-style unit) — 403 non-admin, 200 admin paths
5. **Web pure helpers** — date filter query builders, plain-text render helper if any
6. **Typecheck** — workspace `pnpm run typecheck` after API+web surface changes

## Acceptance criteria

- [ ] `AdminGuard` after `AuthGuard` on every `/admin/*`; non-admin → **403**
- [ ] `ADMIN_USER_IDS` comma-separated; empty/missing = fail-closed
- [ ] Web `/admin/*` separate layout; non-admin redirect; student nav does not expose admin by default
- [ ] Usage/Cost UI: from/to/model filter; totals + table from existing API
- [ ] Feedback inbox: paginated admin list with type, message (plain text), allowContact, context, createdAt, userId
- [ ] Tests: guard allow/deny; feedback list contract; typecheck pass
- [ ] Deploy/env docs mention `ADMIN_USER_IDS`

## Risks

| Risk | Severity | Mitigation |
| --- | --- | --- |
| Open usage-stats for any signed-in user | High | Ship AdminGuard in phase 1 before/with UI |
| Empty allowlist in prod | Med | Fail-closed + deploy doc |
| Stored XSS via feedback message | Med | Text-only rendering |
| PII in inbox (userId + free text) | Med | Admin-only; no public logs |
| Scope creep reply/status/CMS | Med | Hard non-goals |

## Open questions

None material — locked in issue #66 brainstorm.

## Implementation notes (verified)

- `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts` — `@Controller('admin')` + `@UseGuards(AuthGuard)` only today
- `AuthGuard` sets `request.userId` from Clerk `sub`
- Feedback create: `apps/api/src/feedback/feedback.service.ts` → collection `feedback`
- Pagination pattern: `apps/api/src/submissions/submissions.service.ts` (`page`/`limit`/`total`/`totalPages`)
- Web API client: `apps/web/src/app/api-client.ts` + `AuthTokenProvider`
- Student shell: `apps/web/src/routes/_app.tsx` + `app-shell.tsx` — do not merge admin into primary student sidebar
- Route codegen: `apps/web/src/routeTree.gen.ts` exists — must regenerate after new routes
- Env examples: root `.env.example` and `apps/api/.env.example` both need `ADMIN_USER_IDS`
- `ForbiddenException` already used in API services (payment, shared-submissions)

## Validation Log

### Verification Results (2026-07-23)

- Claims checked: 9
- Verified: 9 | Failed: 0 | Unverified: 0
- Tier: Standard (4 phases)
- Failures: none

### Decisions confirmed from issue #66 (locked brainstorm — no product reopen)

| Topic | Decision | Source |
| --- | --- | --- |
| Admin identity | Env allowlist `ADMIN_USER_IDS` | Issue locked #1 |
| V1 modules | Gate + Usage/Cost + Feedback inbox | Issue locked #2 |
| Audience | Admin/operator only | Issue locked #3 |
| Student post-login | Unchanged `/questions` | Issue locked #4 |
| Admin IA | Separate `/admin` shell | Issue locked #5 |
| Client gate | `GET /admin/me`, no browser allowlist | Issue recommended KISS |
| Feedback status/reply | Out of v1 | Non-goals |
| Onboarding on admin routes | Skip OnboardingGuard on `_admin` layout | Phase 3 risk mitigation |

### Whole-Plan Consistency Sweep (validation)

- No stale student-dashboard language in plan files
- Guard composition consistent across phases
- Contracts/API/UI field lists match

## Red Team Review

| ID | Severity | Finding | Evidence | Disposition | Action |
| --- | --- | --- | --- | --- | --- |
| RT1 | Critical | usage-stats open to any signed-in user until AdminGuard ships | `ai-usage-stats.controller.ts:6-7` AuthGuard only | Accept | Phase 1 first; no UI before guard |
| RT2 | High | New admin endpoints must class-level `@UseGuards(AuthGuard, AdminGuard)` — method-only easy to miss | Nest pattern in grading controller mixes method guards | Accept | Always class-level on admin controllers |
| RT3 | High | Stored XSS if message rendered as HTML | FAB release note + free-text `message` field | Accept | Plain text only in phase 3 AC |
| RT4 | Medium | Admin layout must not inherit student OnboardingGuard or operators blocked | `_app.tsx` wraps OnboardingGuard | Accept | `_admin` skips onboarding |
| RT5 | Medium | Env docs incomplete if only root `.env.example` | `apps/api/.env.example` is real API env surface | Accept | Phase 1+4 update both env examples |
| RT6 | Medium | `routeTree.gen.ts` stale → 404 admin routes | `apps/web/src/routeTree.gen.ts` present | Accept | Phase 3 regenerate + typecheck |
| RT7 | Low | Allowlist not hot-reloaded | ConfigService constructor snapshot | Reject | Restart acceptable for v1 |
| RT8 | Low | 403 reveals “exists but forbidden” vs 404 | REST convention | Reject | AC explicitly wants 403 |

### Applied plan deltas

- Class-level guards mandatory on all admin controllers
- Dual env example files
- Explicit route tree regen
- Admin layout skips onboarding

### Whole-Plan Consistency Sweep (red-team)

- Phases 1–4 re-checked for RT1–RT6 language
- No remaining contradictions
- Ready for cook
