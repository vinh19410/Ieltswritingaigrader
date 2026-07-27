---
title: "Admin user detail submission history"
description: "Admin read-only user drill-down: profile header + paginated submission history + essay/grading detail under AdminGuard."
status: pending
priority: P1
effort: "1d"
tags: [admin, submissions, read-only, issue-91]
created: 2026-07-26
issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/91
branch: feat/admin-user-detail-history
---

# Admin user detail submission history

## Overview

Ship admin user drill-down from `/admin/users` → `/admin/users/$userId` (header + history) → `/admin/users/$userId/submissions/$id` (read-only essay + grading). Thin admin APIs under existing `AdminGuard`; reuse `SubmissionListItem` / `SubmissionDetail` and student list/detail presentation with write CTAs stripped. **Do not** add `?userId=` on student `/submissions`.

Source of truth: [issue #91](https://github.com/vinh19410/Ieltswritingaigrader/issues/91).

## Locked decisions (from issue + gates)

| Decision | Choice |
|----------|--------|
| Auth | Class-level `AuthGuard` + `AdminGuard` on `AdminController` |
| Student API | No contract/ownership change on `GET /submissions*` |
| Query reuse | Extract shared submission list/detail helpers; call from student + admin with `targetUserId` |
| Profile shape | Same fields as `AdminUserListItem` (alias or thin wrapper) |
| Profile missing Clerk | Clerk status 404 → try Mongo-only profile (graded/Anonymous list parity); else true empty → 404. Non-404 Clerk errors → BadGateway (not 404) |
| Detail CTAs | No share / comment / email PDF / rewrite; `readOnly` + `showExport={false}`; omit `submissionId`; **strip rewrite cache fields** from grading payload passed to UI |
| History links | `SubmissionHistoryList` **must** accept required link builder (student default preserved) |
| Audit logging | Deferred (not in issue AC) |
| CRM/charts | Out of scope |
| Ship target | beta (`develop`) |

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Admin opens user history + submission detail in ≤ few clicks | P1 |
| 2 | Non-admin → 403 on all new admin endpoints | P1 |
| 3 | Student submissions ownership model unchanged | P1 |
| 4 | Focused contracts + service tests green | P1 |
| 5 | Docs architecture/codebase-summary updated | P2 |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contracts + shared submission queries](./phase-01-start.md) | Pending |
| 2 | [Admin API endpoints](./phase-02-admin-api-endpoints.md) | Pending |
| 3 | [Web admin detail UI](./phase-03-web-admin-detail-ui.md) | Pending |
| 4 | [Docs and verification](./phase-04-docs-and-verification.md) | Pending |

### File ownership

| Phase | Owns |
|-------|------|
| 1 | `packages/contracts/**`, `apps/api/src/submissions/**` helpers |
| 2 | `apps/api/src/admin/**` |
| 3 | `apps/web/src/**` admin + shared list props |
| 4 | `docs/**`, final gates |

## Dependency graph

```text
Phase1 → Phase2 → Phase3 → Phase4
```

Sequential: contracts/helpers before admin service; API before web clients; docs after behavior ships.

## Success Criteria

- [ ] Admin allowlisted opens `/admin/users/{id}` with header matching list row fields + ≥0 submissions page
- [ ] Click submission opens detail with essay text + overallBand/criteria when graded (or null grading like student)
- [ ] Non-admin admin endpoints → **403**
- [ ] Student `GET /submissions` has no `userId` query / ownership unchanged
- [ ] Admin detail has no write CTAs (share, comment, email PDF, rewrite)
- [ ] Focused tests green: contracts + admin users/submissions service

## Non-goals

- CRM/coaching UI, charts, band history, usage stats, impersonation
- Parity write actions with student detail
- Special Full Test pairing beyond existing essay list fields

## Risks

| Risk | Mitigation |
|------|------------|
| Duplicate aggregation drift | Shared helper module used by both services |
| Rewrite CTA / cache leak | Omit `submissionId` + `readOnly` + `showExport={false}` + strip rewrite fields from admin grading payload |
| Profile vs graded Anonymous | Mongo fallback profile when Clerk gone but essays/grades exist |
| Clerk outage ≠ 404 | Map only Clerk 404; other errors → BadGateway |
| Circular module deps | Pure helpers under `submissions/` imported by admin; avoid Admin↔Submissions Nest cycle |

## Cook handoff

```bash
/ak:cook --tdd --auto plans/260726-1148-admin-user-detail-submission-history/plan.md
```

## Validation Log

### Session 1 — 2026-07-26
**Trigger:** `/ak:vibe` gates; source issue #91 + advise report already locked product decisions
**Questions asked:** 0 live (pre-answered by issue AC)
**Verification:** Standard tier — AdminGuard class-level VERIFIED `admin.controller.ts:20-21`; student `userId` from JWT only VERIFIED `submissions.controller.ts:13-32`; nav prefix `/admin/users/abc` VERIFIED `admin-nav-active.test.ts:26-28`; rewrite not gated by `readOnly` alone VERIFIED `GradingResults.tsx:161-168` + rewrite section cache display

#### Confirmed Decisions
- Shared helpers over Nest inject of SubmissionsService — issue recommendation
- Strip rewrite cache fields for admin UI — red-team High
- Clerk 404 vs BadGateway split + Mongo fallback profile — red-team High
- History list link builder required — red-team Medium
- Audit log deferred — out of issue AC

#### Action Items
- [x] Propagate decisions into phases 2–3 and risk table

#### Impact on Phases
- Phase 2: Clerk error mapping + Mongo fallback `getUser`
- Phase 3: Required link builder; strip rewrite fields on detail

### Whole-Plan Consistency Sweep
- Searched for superseded "omit submissionId alone = no rewrite" — updated to include strip rewrite fields
- Searched for "optional getItemLink" — marked required in phase 3
- No unresolved contradictions

## Red Team Review

| ID | Severity | Disposition | Summary |
|----|----------|-------------|---------|
| RT-S1 | Medium | Reject | Admin audit logging — out of issue AC / YAGNI for v1 |
| RT-S2 | Medium | Accept (partial) | Rewrite gating fragile — addressed by strip rewrite fields + omit submissionId (not expanding GradingResults API this issue) |
| RT-S3 | Medium | Accept | History list link must be parametrized + tested |
| RT-A1 | High | Accept | Shared-view pattern still shows cached rewrite — strip fields |
| RT-A2 | Medium | Accept | Link parametrization required, not optional |
| RT-A3 | Medium | Accept | Clerk error status mapping (404 vs BadGateway) |
| RT-F1 | High | Accept | Same as RT-A3 — try/catch + status check |
| RT-F2 | High | Accept | Graded Anonymous rows — Mongo fallback profile instead of hard 404 |
| RT-F3 | Medium | Accept | Add routeTree regen to regression gates |

### Whole-Plan Consistency Sweep
- Accepted findings applied to locked decisions, risks, phases 2–4
- Rejected audit logging left deferred only
- Unresolved contradictions: none

<!-- slug: admin-user-detail-submission-history -->
