---
title: "Shared IELTS Submission Comments"
description: "Authenticated share links for graded submissions plus top-level review comments. Dedicated submission_shares + share_comments collections; author always anonymous; rewrite cached-only for viewers."
status: pending
priority: P1
effort: "3-4d"
tags: [feature, sharing, comments, auth, nestjs, react, tdd]
created: 2026-07-20
issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/31
branch: feat/issue-31-shared-submission-comments
source: plans/reports/260720-2056-shared-comments-brainstorm.md
---

# Shared IELTS Submission Comments

## Overview

Ship authenticated sharing for graded IELTS submissions from `/results` and `/submissions/:submissionId`, plus top-level plain-text comments. Approved design: dedicated `submission_shares` (opaque token → essay) and `share_comments` collections; live join to `essays` + `grading_results`; author always anonymous; commenter identity public/anonymous per comment; rewrite is cached-only for viewers (no AI generation, no quota). Shared route sits outside `/_app` so phone-sized devices can open the link without `ProductDeviceGuard`.

## Source of truth

- GitHub issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/31
- Brainstorm: `plans/reports/260720-2056-shared-comments-brainstorm.md` (approved approach A)
- Ship mode for vibe: **beta** (`develop` target)

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Owner enable/disable share + copy link from `/results` and submission detail | P1 |
| 2 | Authenticated viewers open `/shared/$shareToken` (mobile-friendly, no device gate) | P1 |
| 3 | Shared view parity with current result UI (scores, criteria, annotations, errors, cached rewrite) | P1 |
| 4 | Top-level comments: public/anonymous, edit/delete own only, 2k chars, page/limit 20 | P1 |
| 5 | Privacy: never expose ownerId, commenterUserId, email, internal submissionId to viewers | P1 |
| 6 | Token rotate on re-enable; disabled → not-found; no rewrite gen / no grading quota | P1 |

## Non-goals (deferred)

- Replies, likes, notifications, report/moderation UI, attachments, realtime
- Snapshotting full grading payloads into share docs
- Reintroducing hidden `paragraphFeedback` / `vocabularyEnhancements` UI
- Unauthenticated public viewing

## Architecture (locked)

```text
Owner (AuthGuard + userId)
  GET/PUT /submissions/:submissionId/share
    → submission_shares { shareToken, submissionId, ownerUserId, status, timestamps }

Viewer (AuthGuard, any signed-in user)
  GET  /shared-submissions/:shareToken
  GET  /shared-submissions/:shareToken/comments?cursor&limit=20
  POST /shared-submissions/:shareToken/comments
  PATCH/DELETE .../comments/:commentId
    → join essays + grading_results (live)
    → share_comments { shareToken, commenterUserId, content, identityMode, displayName?, avatarUrl?, timestamps }
    → strip internal IDs from responses
```

### Token lifecycle

- Create: cryptographically random opaque token ≥128 bits (`randomBytes(16)`+base64url or stronger).
- Disable: set `status=disabled`; viewers get 404 (same as missing).
- Re-enable: mint **new** `shareToken` (old link stays dead). Comments stay on the share record (key by share doc id or historical tokens — implement as comments keyed by share document `_id` OR keep comments on last token only if re-enable creates new share row; **decision: update existing share row, store `shareToken` as current active token, comments keyed by `shareId` (ObjectId of submission_shares) so re-enable keeps comment history**).

**Plan decision (explicit):** comments use `shareId` (ObjectId of `submission_shares`) as foreign key; public URL still uses current `shareToken`. This keeps comments across disable/re-enable while rotating the URL token.

### Identity

- **MVP (KISS):** resolve single-user public identity at comment write via `createClerkClient().users.getUser(userId)` (mirror `NotificationService.getUserEmail` pattern). Snapshot `displayName` + `avatarUrl` only when `identityMode=public`.
- Do **not** extract `LeaderboardService.resolveUserIdentities` / Redis leaderboard cache in this feature unless a second batch call site appears.
- If Clerk fails on public comment write → **fail request (502/503)**, do **not** persist Anonymous snapshot for public mode.
- Anonymous comments: no identity fields; UI label generic.
- Author of submission: never shown, including when owner views own share.

### Web

- Share control on `ResultActionsSection` (used by `GradingResults` on both entry points).
- Route: `apps/web/src/routes/shared.$shareToken.tsx` (or `shared/$shareToken`) **outside** `/_app` and `/_fullscreen` so no `ProductDeviceGuard` / onboarding gate; still requires Clerk sign-in + `AuthTokenProvider`.
- Add `/shared/` to `SAFE_RETURN_PREFIXES` in `apps/web/src/app/auth-return-url.ts`.
- Rewrite section: support **cached-only** when `submissionId` is absent (shared response must not include owner `submissionId`).

## Phases (TDD)

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [Contracts, indexes, token helpers (tests first)](./phase-01-start.md) | Pending | — |
| 2 | [API share lifecycle + identity resolver](./phase-02-api-share-lifecycle-identity-resolver.md) | Pending | 1 |
| 3 | [API shared read + comments + throttle](./phase-03-api-shared-read-comments-throttle.md) | Pending | 2 |
| 4 | [Web share dialog and entry points](./phase-04-web-share-dialog-and-entry-points.md) | Pending | 2 |
| 5 | [Web shared route, comments UI, cached rewrite](./phase-05-web-shared-route-comments-ui-cached-rewrite.md) | Pending | 3, 4 |
| 6 | [E2E coverage and docs](./phase-06-e2e-coverage-and-docs.md) | Pending | 5 |

## Key files

### Create

- `packages/contracts/src/shared-submission-contracts.ts`
- `apps/api/src/shared-submissions/` module (controller, service, tests)
- `apps/api/src/auth/user-identity.service.ts` (extract from leaderboard)
- `apps/web/src/routes/shared.$shareToken.tsx` (or nested under lightweight layout)
- `apps/web/src/app/components/share-submission-dialog.tsx`
- `apps/web/src/app/components/shared-comments-section.tsx`
- Web API client helpers + query options for share/comments

### Modify

- `packages/contracts/src/index.ts`
- `apps/api/src/app.module.ts`
- `apps/api/src/database/ensure-indexes.service.ts`
- `apps/api/src/submissions/submissions.controller.ts` (+ service for owner share endpoints) **or** nest owner share under shared-submissions module with ownership checks
- `apps/api/src/leaderboard/leaderboard.service.ts` (use shared identity service)
- `apps/web/src/app/components/grading-results-feedback-sections.tsx` (`ResultActionsSection`)
- `apps/web/src/app/components/GradingResults.tsx` (pass `submissionId` / share props)
- `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` + display model (cached-only path)
- `apps/web/src/app/auth-return-url.ts`
- i18n locale files as needed
- Docs listed in phase 6

## Acceptance Criteria

- [ ] Owner enables/disables sharing from `/results` and `/submissions/:id`; copies valid link
- [ ] Unauthenticated viewer → sign-in with return to original `/shared/...`
- [ ] Authenticated viewer sees same visible result sections as owner (current UI parity), including cached rewrite when present
- [ ] Author identity never displayed
- [ ] Public + anonymous comment modes work per comment
- [ ] Content 1–2000 chars validated; list uses page/limit max 20 (reuse `PaginatedResponse` pattern)
- [ ] Commenter edits/deletes own only; owner cannot delete others' comments
- [ ] Disabled share → 404; re-enable rotates token (old link 404)
- [ ] Shared reads never call `POST /grading/:id/rewrite` or reduce grading quota
- [ ] Responses omit ownerId, commenterUserId, email, internal submissionId
- [ ] Contract + API unit tests + component/route tests + authenticated E2E cover above
- [ ] Mobile layout usable on shared route (no phone device gate)

## Risks

| Risk | Mitigation |
|------|------------|
| Leaking internal IDs in shared DTO | Explicit response mapper + contract tests asserting absence |
| Rewrite fetch on shared page burns quota | Cached-only mode when no submissionId; never pass owner id to client |
| Token enumeration | Opaque random ≥128 bits; rate limit; no sequential IDs |
| Comment abuse (no moderation) | Write throttle; beta-only scope; document deferral of report UI |
| Device guard blocks shared links | Route outside `/_app` / `/_fullscreen` |
| Identity trust from client | Server-side Clerk resolver + snapshot at write |

## Test strategy (TDD)

1. **Contracts first:** Zod schemas + pure token helpers via `node --import tsx --test packages/contracts/test/*.test.ts` (no package `test` script today).
2. **API service tests:** ownership, **atomic** token rotate, 404 on disabled, comment authz (incl. owner cannot delete others), mapper strips secrets/`submissionId`, no rewrite side effects, public identity Clerk-fail → error.
3. **Web pure-helper tests only** (`apps/web/test/*.test.ts`): rewrite cached-only visibility, return URL allows `/shared/`, share URL builder / comment client validation. No React Testing Library harness.
4. **E2E (single storageState best-effort):** enable share → open shared route → comment → disable → 404. Cross-user authz is **API-unit mandatory**, not E2E-only.

## Implementation route

- Route: **feature** via `/ak:cook --tdd --auto`
- Ship: **beta** (`/ak:ship beta`)

## Success Criteria

- [ ] All phase success criteria checked
- [ ] Focused tests green; typecheck/check pass for touched packages
- [ ] Issue #31 updated with plan link + pipeline state
- [ ] Ready for code-review → ship beta

## Unresolved questions

- None for MVP (assumptions locked in brainstorm + plan decision on `shareId` FK for comments).

## Validation Log

### Verification Results (2026-07-20)

- Claims checked: 18
- Verified: 14 | Failed: 4 | Unverified: 0
- Tier: Full (6 phases)
- Source of product decisions: issue #31 + brainstorm (authenticated share, not guest-public)

#### Failures corrected into plan (no product ambiguity)

1. **Rewrite null-guard** — `grading-full-essay-rewrite-section.tsx:54` `if (!submissionId) return null` blocks cached-only shared view even when cache props exist. Phase 5 must change this guard to allow cache-only render; `shouldFetchRewrite` already false without submissionId (`grading-rewrite-section-display-model.ts:55-59`).
2. **Test harness commands** — `@writebuddy/contracts` has **no** `test` script (`packages/contracts/package.json`); contract tests live in `packages/contracts/test/*.test.ts` and run via `node --import tsx --test`. Web unit tests live in `apps/web/test/*.test.ts` (no web `test` script). API uses `node --import tsx --test` per package scripts (e.g. `test:grading`). Phases updated to exact commands.
3. **Submission detail entry path** — share must also flow through `submission-detail-view.tsx` which wraps `GradingResults` (`submission-detail-view.tsx:27-37`); `result.submissionId` comes from `gradingResult` (service sets it in `submissions.service.ts:146`). Ensure `GradingResults` passes `result.submissionId` into actions (not only route param).
4. **Write throttle pattern** — codebase uses global `ThrottlerGuard` + `@SkipThrottle()` on webhooks (`payment.controller.ts:81`); no existing `@Throttle()` tighter write example. Phase 3 specifies `@Throttle` from `@nestjs/throttler` on comment POST/PATCH **or** small dedicated counter — not grading `TierAwareQuotaGuard`.

#### Verified anchors

- Owner submissions: `submissions.controller.ts` + `userId` filter `submissions.service.ts:103-110`
- Indexes: `ensure-indexes.service.ts`
- Identity: private `resolveUserIdentities` `leaderboard.service.ts:218-290` + `leaderboard_user_identities`
- Device guard only `_app` / `_fullscreen`: `product-device-guard.test.ts:37-55`
- Auth return prefixes: `auth-return-url.ts:1-16` missing `/shared`
- Rewrite owner endpoint: `grading.controller.ts:190` + quota guard
- Body validation: controller `safeParse` pattern (grading/payment/vocabulary)
- E2E dir: `playwright.config.ts` `testDir: ./tests/e2e` (thin today)
- UI dialog: `apps/web/src/app/components/ui/dialog.tsx` exists
- Result actions: `grading-results-feedback-sections.tsx:116-131` New Essay only

### Validation decisions (from locked issue; no open product forks)

| Topic | Decision |
|-------|----------|
| Viewer auth | Signed-in required (issue locked) |
| Author anonymity | Always anonymous |
| Comment FK | `shareId` (ObjectId) so history survives token rotate (locked: comments stay on share record) |
| Token rotate | Only disabled → active transition; **atomic** conditional update |
| Shared route | Outside `/_app` + `/_fullscreen`; no ProductDeviceGuard; no OnboardingGuard; unauth redirect **must** pass `returnUrl` |
| Rewrite on share | Cached-only; never `POST .../rewrite`; incomplete cache → hide rewrite (document) |
| Owner comment moderation | No delete override |
| Pagination | page/limit 20 (not cursor) |
| Identity | Inline Clerk `getUser` at write; no leaderboard extract |
| E2E multi-user | Best-effort; cross-user authz must be API unit-tested |

## Red Team Review

Sources: Assumption Destroyer, Failure Mode Analyst, Scope Critic (Security agent incomplete — security items covered by failure/assumption findings). Date: 2026-07-20.

| ID | Severity | Disposition | Rationale / plan change |
|----|----------|-------------|-------------------------|
| F-ASM-1 | Critical | Accept | Real test commands only (`node --import tsx --test`); no fake package `test` scripts |
| F-ASM-2 / F-FAIL-2 | Critical | Accept | Fix `if (!submissionId) return null`; incomplete cache hide rewrite |
| F-FAIL-1 | Critical | Accept | Atomic `findOneAndUpdate` share state machine + E11000 re-read |
| F-ASM-3 / F-SCOPE-1 | High | Accept | Drop UserIdentityService extract; inline Clerk like NotificationService |
| F-ASM-4 | High | Accept | Shared grading schema omits `submissionId`; contract test rejects leak |
| F-ASM-5 | High | Accept | Web tests = pure helpers; UI via E2E/manual checklist |
| F-ASM-6 | High | Accept | Shared unauth → `/sign-in?returnUrl=/shared/...` + SAFE prefix |
| F-FAIL-3 / F-SCOPE-3 | High | Accept | page/limit pagination reuse; drop cursor helpers |
| F-FAIL-4 | High | Accept | Public identity Clerk fail → 502/503, no Anonymous snapshot |
| F-FAIL-5 | High | Accept | Cross-user authz API unit mandatory |
| F-FAIL-6 | Medium | Accept | SharedSubmissionsModule owns share+comments; no circular Submissions import |
| F-SCOPE-2 | High | Reject | `shareId` FK required by locked “comments remain on share record” after token rotate |
| F-SCOPE-4 | Medium | Reject | Keep 6 phases for cook TDD granularity; content simplified |
| F-SCOPE-5 | Medium | Accept (partial) | Prefer `@Throttle` only; docs min: changelog + system-architecture (+ codebase-summary if routes listed) |
| F-SEC-1 | Critical | Accept (partial) | Token hygiene on `/shared/*`: referrer policy, Sentry scrub, mask GA/FB page path — not one-time code exchange |
| F-SEC-2 | High | Accept | Allowlist mapper + shared schema omits `submissionId` (same as F-ASM-4) |
| F-SEC-3 | High | Accept (partial) | Comment write throttle keyed by **userId** (custom tracker), not IP-only; no grading quota |
| F-SEC-4 | High | Accept | Public displayName: fullName/username/`Learner` only — **never** email local-part |
| F-SEC-5 | High | Reject (MVP) | No TTL/viewer ACL in beta; risk documented (controlled sharing). Defer expiry |
| F-SEC-6 | Medium | Reject (MVP) | Owner moderate deferred by locked rules; keep write throttle + plain text |

### Whole-Plan Consistency Sweep

- Identity extract removed from goals/phases.
- Cursor pagination removed; page/limit adopted.
- Atomic share lifecycle + Clerk fail policy added.
- Test harness claims match repo.
- Rewrite null-guard + incomplete-cache policy consistent across plan/phase 3/5.
- Security: token analytics hygiene + userId throttle + no email-derived public names.
- No unresolved contradictions remaining for cook.

<!-- slug: shared-ielts-submission-comments -->
