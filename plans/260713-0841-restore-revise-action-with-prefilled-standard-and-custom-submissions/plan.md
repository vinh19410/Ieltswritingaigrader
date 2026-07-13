---
title: "Restore revise action with prefilled standard and custom submissions"
description: "Restore normal-result revision navigation and conditionally hydrate standard or custom submissions from existing transient flow state."
status: completed
priority: P1
effort: 6h
issue: 24
branch: codex/feat/restore-revise-prefill
tags: [feature, frontend, routing, zustand, tdd]
blockedBy: []
blocks: []
created: 2026-07-13
---

# Restore revise action with prefilled standard and custom submissions

## Overview

Restore **Viết lại** on normal grading results. Reuse `selectedQuestion`, `revisionEssayContent`, and `revisionEssaySections`; preserve **Nộp bài khác** reset behavior; keep Full Test, raw file persistence, scoring, and improved-essay generation outside scope.

## Scope Challenge

- Existing code: normal submit revision prefill and server-extracted file text already exist.
- Minimum change: optional results action, route/search helpers, guarded custom hydration, revision-safe selected-question update, focused tests.
- Complexity: about 10 existing files plus 2 focused tests; no dependency or new service.
- Selected mode: **HOLD SCOPE**, `hard --tdd`; issue #22/#24 decisions stay unchanged.

## Cross-Plan Context

- Related completed plan: `260610-1618-deeper-feedback-inline-annotation-smart-revision` established revision state and normal submit prefill.
- Related stale pending plan: `260709-1325-ipad-grading-layout-rewrite-score`; shared results surface only, no dependency or scope change.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Revision contracts and state](./phase-01-start.md) | Completed |
| 2 | [UI integration and verification](./phase-02-ui-integration-and-verification.md) | Completed |

## Success Criteria

- [x] Normal results show both **Viết lại** and **Nộp bài khác**.
- [x] Published/fallback revision opens `/submit/:questionId?revise=true` with previous sections.
- [x] Custom revision opens `/questions?tab=custom&revise=true` with task, type, prompt, Task 1 image when present, and prior essay text.
- [x] File-based revision uses server-extracted text and never restores the raw file.
- [x] Normal custom-tab visits stay clean; **Nộp bài khác** still resets state; Full Test stays unchanged.
- [x] Focused web tests, web typecheck, workspace check/build, and review gates pass.

## Completion Evidence

- PR: `https://github.com/vinh19410/Ieltswritingaigrader/pull/26`
- Review: iteration 1, 0 Critical, 0 Important, verdict Approve; GitHub self-PR fallback posted as `COMMENTED`.
- Tests: 40 web + 6 API tests pass; workspace check 8/8 tasks; diff check pass.
- CI: no GitHub checks configured/reported; local production build/typecheck green.
- Merge: skipped by request; ready label applied after final sync.

## Dependencies

- No new package. Keep current TanStack Router, Zustand, React, i18n, and `node:test` patterns.

## Red Team Review

### Session — 2026-07-13

**Findings:** 4 (1 accepted, 3 rejected) — 1 High, 3 Medium.

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Direct standard submit does not retain fetched question for result revision | High | Accept | Phase 1, Phase 2 |
| 2 | Flow state can survive account switching in one tab | High | Reject — real pre-existing auth/state boundary; issue #24 cannot silently expand into auth ownership | Follow-up issue |
| 3 | Crafted mismatched `?revise=true` can reuse stale essay content | Medium | Reject — pre-existing submit-route behavior; action generated here always binds correct ID | Existing route hardening backlog |
| 4 | Stale normal `/results` remains reachable during Full Test | Medium | Reject — pre-existing route isolation behavior; Full Test revision explicitly out of scope | Full Test backlog |

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, both phase files.
- Decision deltas checked: 1 accepted direct-submit state sync; 3 rejected scope expansions.
- Reconciled stale references: 3.
- Unresolved contradictions: 0.

## Validation Log

### Session 1 — 2026-07-13

- Tier: Light (2 phases); claims checked: 10; verified: 10; failed: 0; unverified: 0.
- Verified paths/symbols: three `GradingResults` callers, existing revision store fields, file-extracted text success path, submit-route prefill, destructive `setSelectedQuestion`, `resetFlow`, route search validators, locale keys, Node test harness.
- Confirmed source-of-truth decisions: HOLD scope; custom hydration only with `revise=true`; no raw file restore; no Full Test revision; no scoring/rewrite/dependency changes.
- Plan propagation: accepted direct-submit question sync added to both phases; rejected findings did not alter approved scope.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, both phase files.
- Stale terms and superseded assumptions found: 0.
- Unresolved contradictions: 0.
- Recommendation: eligible for TDD implementation.

## Unresolved Questions

None.

<!-- slug: restore-revise-action-with-prefilled-standard-and-custom-submissions -->
