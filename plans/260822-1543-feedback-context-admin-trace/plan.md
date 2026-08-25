---
title: "Feedback context admin trace"
description: "Persist screen + exercise IDs on Góp ý so admin can trace which page and which writing task a user was on."
status: completed
priority: P2
effort: 6h
issue: 238
branch: develop
tags: [feature, frontend, api, feedback]
blockedBy: []
blocks: []
created: 2026-08-22
---

# Feedback context admin trace

## Overview

Góp ý FAB today stores only `path` + `locale` + `appVersion`. Admin cannot tell which screen or which exercise. Extend the existing optional `feedbackContextSchema` in place so `POST /feedback` persists a `screen` enum plus opaque IDs. Same endpoints, same Mongo `feedback` collection, all new fields optional.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Optional `screen` + exercise IDs on shared context contract + persist allowlist | P1 |
| 2 | FAB sends route-owned IDs via a pure helper (URL wins; store only on owned paths) | P1 |
| 3 | Admin inbox Context cell shows chips + optional submission deep-link. Keep 6 columns | P1 |

## Constraints (locked — do not reverse)

- HOLD scope. Deliver this request. Add nothing else.
- Same `POST /feedback`, same `GET /admin/feedback`, same `feedback` collection.
- All new fields optional. No migration, no backfill, no new required admin fields.
- Privacy (issue #50 / v0.0.22): never persist essay text, question prompt/title, uploads, grading payload, raw query/hash, `shareToken`. Title is content — omit.
- Keep `path` (pathname only; server still strips `?#`), `locale`, `appVersion`.
- IDs max 64, no ObjectId regex (`custom`, `fallback-task1-housing`, 24-hex all valid).
- Do not add: `questionTitle`, `questionTask`, `questionType`, `isCustom`, `revise`, `fullTestTask2Retry`, `tab`, `checkoutTier`, raw search, new columns, new endpoints, FAB on onboarding/admin/active full-test.
- Custom catalog title is `"Custom question"` / `"Custom"` — useless. Custom stays `questionId="custom"`.
- `normalizeContext` is a second allowlist copy. Zod strips unknown. Ship contracts + service + FAB together.

## Architecture sketch

```
GlobalFeedbackFab (AppShell + _fullscreen)
  → buildFeedbackContext({ pathname, questionsTab, locale, appVersion, id slices })
       URL ids win; store ids only if path owns them
  → POST /feedback  (AuthGuard, unchanged)
  → createFeedbackRequestSchema (Zod strip unknown)
  → FeedbackService.normalizeContext (copy allowlist only)
  → Mongo feedback.context
  → GET /admin/feedback → inbox Context cell chips
       optional Link /admin/users/$userId/submissions/$submissionId
```

**Screen enum (exact):** `questions | custom | full_test_picker | submit | results | submissions | full_test_results | other`

**New optional IDs:** `questionId`, `submissionId`, `fullTestSessionId`, `task1QuestionId`, `task2QuestionId` (each `string` trim min 1 max 64).

## Data flow

| Stage | In | Transform | Out |
|-------|----|-----------|-----|
| FAB | pathname, `parseQuestionsSearch` tab, store id slices | ownership matrix | `FeedbackContext` (no prompt/essay/search) |
| Controller | raw body | `createFeedbackRequestSchema.safeParse` | typed request or 400 |
| Service | parsed context | strip `?#` on path; copy allowlisted keys only | Mongo `context` |
| Inbox | `item.context` | render path/locale/version + chips | 6-col table; link if `submissionId` |

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|-------------|------|--------|
| Predecessor (shipped, do not reopen) | `plans/260721-1542-global-feedback-fab/` | shipped |
| Blocks | none | — |
| Blocked by | none | — |

## Phases

| # | Phase | Status | Depends | Effort | File ownership |
|---|-------|--------|---------|--------|----------------|
| 1 | [Shared contracts and API persist](./phase-01-start.md) | Pending | — | 2h | `packages/contracts/src/feedback-contracts.ts`, `packages/contracts/test/feedback-contracts.test.ts`, `apps/api/src/feedback/feedback.service.ts`, `apps/api/src/feedback/feedback.service.test.ts` |
| 2 | [Client context collector and FAB](./phase-02-client-context-collector-and-fab.md) | Pending | 1 | 2.5h | `apps/web/src/app/feedback-context.ts` (create), `apps/web/test/feedback-context.test.ts` (create), `apps/web/src/app/components/global-feedback-fab.tsx` |
| 3 | [Admin inbox chips](./phase-03-admin-inbox-chips.md) | Pending | 1, 2 | 1.5h | `apps/web/src/app/components/admin-feedback-inbox.tsx` (+ extract if >200 lines); one sentence `docs/system-architecture.md:56` |

## Success Criteria

- [ ] New context fields optional; legacy `{ path, locale, appVersion }` still parses and lists.
- [ ] Admin can see `screen` + exercise IDs for submit/results/submissions/full-test-results/custom picker.
- [ ] Tracking/profile/leaderboard/plans/checkout **and** `/submit/*` + `/submissions` (list + detail) never attach leftover Zustand / `wb_full_test_session` IDs. Default-deny: only the IDs listed for that matrix row.
- [ ] No essay, prompt, title, query, hash, or grading payload in stored `context`.
- [ ] Inbox still 6 columns; chips in Context cell; submission chip links when `submissionId` present.
- [ ] Focused contract + service + helper tests green; no new endpoints/migrations.

## Out of scope

- New collection, new routes, Mongo index, backfill.
- FAB on onboarding, admin, landing, auth, share, active `/full-test`.
- Question title/task/type, `tab` field, checkout tier, N+1 title fetch.
- Changing `shouldShowGlobalFeedbackFab` hide rule.

## Docs impact

None in this plan for changelog. `docs/codebase-summary.md` does **not** enumerate the 3-field context (only "allowlisted fields") — skip it. `docs/system-architecture.md:56` **does** list `path`, `locale`, `appVersion` only — one-sentence update after ship (phase 3). Admin-visible: inbox Context cell grows chips.

## Open questions

None.

## Red Team Review

### Session — 2026-08-22

**Findings:** 12 unique after dedup (7 accepted, 5 rejected)
**Severity breakdown:** 1 Critical accepted, 4 High accepted, 2 Medium accepted; rest rejected
**Reports:** `reports/red-team-security-adversary.md`, `reports/red-team-assumption-destroyer.md`, `reports/red-team-failure-mode-analyst.md`

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `null` ID slices + `z.string().optional()` 400 the whole POST | Critical | Accept | Phase 1+2 |
| 2 | Leftover `wb_full_test_session` on `/submit` and `/submissions/:id` | High | Accept | Phase 2 + success criteria |
| 3 | Helper signature missing `hasGradingResult` in the first block | High | Accept | Phase 2 |
| 4 | Exact `pathname ===` vs trailing slash | High | Accept | Phase 2 |
| 5 | `decodeURIComponent` throw crashes submit | High | Accept | Phase 2 |
| 6 | Helper must omit >64 so FAB never 400s the message | Medium | Accept | Phase 1+2 |
| 7 | Dead `parseQuestionsSearch` import in helper sketch | Medium | Accept | Phase 2 |
| 8 | Server must own/validate IDs (curl bypasses helper) | High | Reject | — |
| 9 | `shareToken` stuffed into ID fields | High | Reject | — |
| 10 | Chip `s:` IDOR via attacker `submissionId` | High | Reject | — |
| 11 | Split schema ObjectId vs catalog ids | High | Reject | — |
| 12 | Zod-parse admin GET; charset XSS; deploy order; dual-FAB hide; chip 404 shell | Med/High | Reject | — |

**Accept rationale**

- F1 verified: store slices are `string \| null` (`app-flow-store.ts:58,216`); form validator does not parse context (`feedback-form-validation.ts:8-11`); controller 400s the whole body (`feedback.controller.ts:23-29`). Helper must omit `null`; ID schema `.nullish()` so a leaked `null` does not 400 the message.
- F2 verified: `resetFlow` does not clear full-test persist (`app-flow-store.ts:357-365`); Task 2 retry goes to `/submit/$id` (`full-test-results.tsx:81-88`). Default-deny + extra matrix rows.
- F3–F7 are implementer-trap contradictions / new crash paths vs current FAB.

**Reject rationale**

- F8: operational context is client-attested, same class as `message` and current `path`. Server cannot know the live route. Not a privilege boundary.
- F9: `message` already accepts 1000 chars of arbitrary text including share URLs. ID fields are not a new channel worth a second schema.
- F10: admin `getSubmissionForUser` queries `{ _id, userId }` (`submission-query-helpers.ts:80-83`). Attacker `submissionId` on attacker `userId` → 404, not victim essay.
- F11: locked — ids include `"custom"` and `fallback-task1-housing` (`writing-questions.ts:18`).
- F12: inbox already renders known keys as React text; GET parse is YAGNI; deploy-order already optional fields; hide rule out of scope; 404 is existing admin error path.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-client-context-collector-and-fab.md`, `phase-03-admin-inbox-chips.md`
- Decision deltas checked: 6 (nullish IDs, default-deny leftover ft, unified `hasGradingResult`, trailing-slash normalize, decode try/catch, omit-before-POST)
- Reconciled stale references: helper signature, matrix `/submit`+`/submissions`, success criteria #3, phase 1 ID schema
- Unresolved contradictions: 0

## Validation Log

### Planner self-verify (2026-08-22)

- Tier: Standard (3 phases)
- Claims checked: 18 | Verified: 18 | Failed: 0 | Unverified: 0

Key verified paths:

- `feedbackContextSchema` 3 fields — `packages/contracts/src/feedback-contracts.ts:11-16`
- `normalizeContext` copies path/locale/appVersion only; path `split(/[?#]/)[0]` — `apps/api/src/feedback/feedback.service.ts:86-99`
- FAB sends pathname/locale/`__APP_VERSION__` — `apps/web/src/app/components/global-feedback-fab.tsx:46,83-91`
- Inbox 6 cols, Context cell path/locale/version — `apps/web/src/app/components/admin-feedback-inbox.tsx:87-125`
- FAB mounts AppShell + `_fullscreen` — `app-shell.tsx:82`, `_fullscreen.tsx:58`
- `parseQuestionsSearch` allowlist `custom` \| `full-test` — `revision-flow.ts:47-58`
- `GradingResult = Omit<GradingResponse, "essay">`; `toDisplayGradingResult` strips essay only — `app-flow-store.ts:15,78-80`
- `submissionId` top-level on `gradingResponseSchema` — `grading-contracts.ts:329` (researcher-01 deferral is stale)
- `questionId` lives on `essay` — `grading-contracts.ts:55`; after omit, use `selectedQuestion.id` only on `/results` when `gradingResult` present
- Admin submission route exists — `apps/web/src/routes/admin/users.$userId.submissions.$submissionId.tsx:7`
- Custom titles `"Custom question"` / `"Custom"` — `custom-question-setup.tsx:94`, `EssaySubmission.tsx:290`
- Fallback ids not ObjectId — `writing-questions.ts:18` `fallback-task1-housing`
- `fetchAdminFeedback` does not Zod-parse items — `api-client.ts:631-644`
- Do not follow researcher-02 enum (`full_test`, `tab`); locked enum above is source of truth
