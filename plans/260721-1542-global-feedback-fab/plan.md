---
title: "Global Feedback FAB"
description: "Authenticated mini extended Góp ý FAB + dialog posting product feedback via WriteBuddy API/MongoDB without losing essay drafts."
status: pending
priority: P1
effort: "1-2d"
tags: [feature, feedback, fab, api, mongodb, i18n]
created: 2026-07-21
source_issue: "https://github.com/vinh19410/Ieltswritingaigrader/issues/50"
branch: "feat/issue-50-global-feedback-fab"
ship_mode: beta
route: feature
---

# Global Feedback FAB

## Overview

Issue #50 (approved brainstorm): add a global mini extended FAB (`Góp ý`) so authenticated WriteBuddy users can submit product feedback without leaving the current screen or losing an essay draft. Feedback is validated via shared Zod contracts, persisted by authenticated NestJS `POST /feedback` into MongoDB `feedback`, and surfaced only on authenticated product/fullscreen surfaces — never during an active Full Test session.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Shared Zod request/response contracts for product feedback | P1 |
| 2 | Authenticated API + MongoDB persistence with server-derived identity/timestamps | P1 |
| 3 | Discoverable FAB + accessible dialog, mutation, toasts, i18n (vi/en) | P1 |
| 4 | Route-aware placement, Full Test hide, version-badge collision fix | P1 |

## Source of truth

- GitHub issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/50
- Brainstorm report: `plans/reports/260721-1532-global-feedback-fab-brainstorm.md`

## Constraints (non-negotiable)

- Reuse shadcn UI, neutral palette, i18n, TanStack Query, Clerk auth, NestJS, shared Zod contracts, MongoDB patterns.
- Never send essay text, question content, uploads, or grading data with feedback.
- FAB stacking below `z-50` dialogs / grading overlays.
- Hide FAB during active Full Test (timed session) and blocking grading overlays when interaction would conflict.
- Auth required; no public/anonymous feedback on landing/auth/legal pages.
- No admin triage UI, attachments, or automatic essay capture (non-goals).

## Architecture sketch

```
Web FAB (app-shell + _fullscreen)
  → Dialog form (type, message, allowContact)
  → api-client POST /feedback (+ path, locale, appVersion context)
  → NestJS FeedbackController (AuthGuard + Zod)
  → FeedbackService insert into MongoDB feedback
  → createdAt + userId server-derived
```

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [Shared feedback contracts](./phase-01-shared-feedback-contracts.md) | Pending | — |
| 2 | [API MongoDB feedback persistence](./phase-02-api-mongodb-feedback-persistence.md) | Pending | 1 |
| 3 | [Web FAB dialog client i18n](./phase-03-web-fab-dialog-client-i18n.md) | Pending | 1 |
| 4 | [Placement visibility version badge](./phase-04-placement-visibility-version-badge.md) | Pending | 3 |

Phases 2 and 3 can proceed in parallel after phase 1 if ownership stays disjoint (`apps/api` vs `apps/web`).

## TDD strategy

- Contracts: unit tests first for valid/invalid payloads and stripped unknown identity fields.
- API: service tests with mocked `Db` for insert shape + index ensure registration; controller validation 400 paths.
- Web: pure helper tests for visibility rules and form validation; component tests where existing harness allows; avoid brittle full e2e unless already cheap.

## Acceptance criteria (issue + product)

- [ ] `Góp ý` discoverable on authenticated `/_app` surfaces and standard fullscreen submit/result flows.
- [ ] FAB hidden during active Full Test session.
- [ ] Opening/closing form preserves route state and unsaved essay content.
- [ ] Type + message validation clear; submit disabled until valid; pending disables duplicate submit.
- [ ] Success closes form + toast `Cảm ơn bạn đã góp ý!` (i18n key).
- [ ] Failure keeps form values + retryable error toast.
- [ ] Stored docs: `userId`, `type`, `message`, `allowContact`, `context.{path,locale,appVersion}`, `createdAt` only; no essay/grading payload.
- [ ] Version badge no longer collides with bottom-right FAB.
- [ ] Focused unit tests green; typecheck/check pass for touched packages.

## Out of scope

- Screenshot/file attachments
- Admin dashboard / replies / notifications
- Anonymous public feedback
- Grading or Full Test proctoring changes beyond FAB visibility

## Risks

| Risk | Mitigation |
|------|------------|
| FAB covers Submit All / results | Compact pill, 24px inset + safe-area; hide on active Full Test |
| Sensitive context leakage | Explicit context allowlist; path only (no query string) |
| Spam | Auth + global throttler + pending disable + length limits |
| Badge collision | Relocate version badge bottom-left |

## Docs impact

Review after implementation: update `docs/codebase-summary.md` and `docs/system-architecture.md` only if maintainer-facing API surface needs recording. Skip changelog noise for pure internal wiring unless repo convention requires it.

## Open questions

None. Brainstorm fully approved API/MongoDB persistence and interaction design.

## Validation Log

### Session 1 — vibe autonomous (issue #50 approved brainstorm)

**Mode:** autonomous gate under `/ak:vibe` (source issue already locked design).

### Verification Results

- Claims checked: 18
- Verified: 18 | Failed: 0 | Unverified: 0
- Tier: Standard (4 phases)
- Failures: none

Key verified paths:
- `apps/web/src/app/app-shell.tsx` hosts authenticated shell + `VersionBadge`
- `apps/web/src/routes/_fullscreen.tsx` uses `pathname === "/full-test" && hasFullTestQuestions` for active session signal
- `AuthGuard` + `@UserId()` + `MONGO_DB` patterns exist
- Dialog/textarea/select/checkbox/sonner primitives exist
- `lucide-react` exports `MessageSquarePlus`
- Grading overlay and dialog use `z-50`; FAB should use lower z (e.g. `z-40`)
- Full Test "Submit All" is footer bar (not fixed corner); hide FAB on active session still required by product constraint

### Decisions (from issue #50 + brainstorm)

1. Persist via WriteBuddy API + MongoDB — confirmed
2. Mini extended `Góp ý` FAB — confirmed
3. Hide on active Full Test only (`/full-test` + questions loaded); show on submit/results/app shell
4. Context allowlist: path (no query), locale, appVersion only
5. Contracts package non-strict vs strict: match `createShareCommentSchema` style (trim/min/max) without inventing client identity fields; server ignores unknowns
6. Docs: update only if public API surface warrants; default light codebase-summary note for `POST /feedback`

### Whole-Plan Consistency Sweep

- No unresolved contradictions across plan.md and phase-01..04
- Phase file names aligned with plan table
- Ready for red-team / cook

## Red Team Review

### Session 1 — adversarial self-review (3 lenses)

| Severity | Finding | Evidence | Disposition | Action |
|----------|---------|----------|-------------|--------|
| High | Active Full Test detection must not hide FAB on `/full-test/results` | `_fullscreen.tsx` hideBack only for `/full-test` exact path | Accept | Visibility helper: hide only when `pathname === '/full-test' && hasFullTestQuestions` |
| High | Client must not trust identity fields; server always sets userId/createdAt | Auth patterns in user-settings/shared-submissions | Accept | Already in phase 02; reaffirm no client userId |
| Medium | FAB under grading `z-50` overlay may still be focusable if not pointer-blocked by parent | `grading-in-progress-overlay.tsx` pointer-blocking | Reject | Overlay already blocks pointer; YAGNI extra hide signal |
| Medium | Spam via repeated POST | Global ThrottlerGuard in app.module | Accept (document) | Rely on global throttle + pending disable; no custom guard unless abuse appears |
| Medium | Version badge only on app-shell today | `app-shell.tsx` + missing badge on fullscreen | Accept | Relocate badge on shell; no badge work on fullscreen unless added later |
| Low | MessageSquarePlus availability | lucide-react export check | Reject | Icon exists |

### Applied plan deltas

- Phase 04 visibility: exact path `/full-test` only (not results)
- Phase 01: prefer non-strict request schema consistent with share comments; never include userId/createdAt fields

### Whole-Plan Consistency Sweep

- Zero unresolved contradictions after adjudication
- Plan ready for `/ak:cook --tdd --auto`

<!-- slug: global-feedback-fab -->
