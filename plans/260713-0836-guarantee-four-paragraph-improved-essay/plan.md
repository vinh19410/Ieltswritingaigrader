---
title: "Guarantee Four Paragraph Improved Essay"
description: "Enforce exactly four task-specific improved-essay paragraphs while preserving the public rewrite string contract."
status: pending
priority: P1
effort: 1.5d
issue: 25
branch: codex/feat/issue-25-four-paragraph-rewrite
tags: [grading, rewrite, api, frontend, tdd]
blockedBy: []
blocks: []
externalBlockedBy:
  - type: github-issue
    issue: 23
    state: blocked
pipelineState: dependency-blocked
created: 2026-07-13
---

# Guarantee Four Paragraph Improved Essay

## Overview

Implement [issue #25](https://github.com/vinh19410/Ieltswritingaigrader/issues/25) after the integer-score contract from #23. Fresh model output uses an internal exact-length array of task-aware `{ role, content }` items, then backend joins validated content with `\n\n` into the existing `fullEssayRewrite` string. Cache replay and web rendering accept only exactly four non-empty paragraphs. Public API and Mongo persistence stay compatible.

## Dependency Gate

- Current state: **blocked**. Issue #23 is open with no ready PR/head commit.
- Current worktree is scout/plan-only; `origin/develop` is not an acceptable implementation base.
- Before any RED test or source edit: obtain PR #23 URL, head branch, exact head SHA; fetch it; realign/recreate #25 on that SHA; verify `git merge-base --is-ancestor <pr23-sha> HEAD`.
- Re-read #23 diffs for rewrite prompt/parser/contracts/score metadata/tests. Preserve integer-only generated criteria and backend-derived overall bands.

## Scope Challenge

- Existing code: rewrite prompt/parser/service, collocation alignment, cache replay, and result highlighting already exist.
- Minimum change: one shared paragraph-structure helper, internal generated payload validation, cache gates, four `<p>` rendering, focused tests/docs.
- Complexity: four sequential phases across contracts/API/web; no new dependency, migration, public section object, or heading UI.
- Selected scope: **HOLD**, fixed by epic #22 and issue #25.

## Architecture Decision

Use an internal `paragraphs` array of exactly four `{ role, content }` items. Validate the exact task-specific role sequence, trim/reject empty content, reject internal blank-line separators and visible role-heading prefixes. Canonicalize the four content strings with `join("\n\n")`; validate collocations against the joined string; persist and return only `fullEssayRewrite`. Task 1 roles: introduction, overview, body1, body2. Task 2 roles: introduction, body1, body2, conclusion.

## Phases

| Phase | Name | Status | Dependency |
| --- | --- | --- | --- |
| 1 | [Dependency Realignment And Baseline](./phase-01-start.md) | Pending | PR #23 ready |
| 2 | [Validate Four Paragraph Generated Response](./phase-02-validate-four-paragraph-generated-response.md) | Pending | Phase 1 |
| 3 | [Enforce Rewrite Cache And Persistence Structure](./phase-03-enforce-rewrite-cache-and-persistence-structure.md) | Pending | Phase 2 |
| 4 | [Render And Verify Four Paragraph Results](./phase-04-render-and-verify-four-paragraph-results.md) | Pending | Phase 3 |

## Acceptance Criteria

- [ ] Fresh Task 1 and Task 2 rewrites contain exactly four paragraphs in approved order.
- [ ] Empty, 3-item, 5-item, or nested-blank-line model paragraphs fail before persistence.
- [ ] Backend persists/returns compatible joined `fullEssayRewrite`; collocations validate against it.
- [ ] Invalid cached structure regenerates and is never served as legacy fallback/replay.
- [ ] Valid legacy four-paragraph strings that pass existing collocation/metadata gates remain replayable.
- [ ] Web renders exactly four paragraph elements without headings.
- [ ] Focused contracts/API/web tests, workspace typecheck, and review gates pass.

## Verification Commands

```bash
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api exec node --import tsx --test ../../packages/contracts/test/improved-essay-paragraph-structure.test.ts
pnpm --filter @writebuddy/api exec node --import tsx --test src/submissions/submission-rewrite-cache.test.ts
pnpm --filter @writebuddy/api test:grading
pnpm --filter @writebuddy/api typecheck
pnpm --filter @writebuddy/api exec node --import tsx --test ../../apps/web/test/grading-*.test.ts
pnpm run typecheck
pnpm run check
```

## Docs Impact

Minor: after implementation update `docs/codebase-summary.md`, `docs/system-architecture.md`, and `docs/project-changelog.md` for internal role-aware validation, canonical join, invalid-cache regeneration, and four-element rendering. No setup/command docs change.

## Red Team Review

### Session — 2026-07-13

**Findings:** 10 deduplicated (8 accepted, 2 rejected). **Severity:** 5 High, 5 Medium.

| # | Finding | Severity | Disposition | Applied To |
| --- | --- | --- | --- | --- |
| 1 | Contracts/web test runner lacks local `tsx` | High | Accept | All regression gates use API workspace runner |
| 2 | Submission replay test absent from gate | High | Accept | Phase 3 targeted command |
| 3 | Concurrent regeneration can return a loser not persisted | High | Accept | Phase 3 CAS + winner re-read |
| 4 | String array cannot verify task role/order or heading-free content | High | Accept | Phase 2 task-aware role/content schema |
| 5 | Validation logs can expose rewrite phrases | Medium | Accept | Phase 3 redacted diagnostics |
| 6 | Legacy replay wording ignored existing collocation gates | Medium | Accept | Acceptance wording |
| 7 | Counting all component `<p>` elements gives false result | Medium | Accept | Focused pure renderer test |
| 8 | User-visible behavior omitted project changelog | Medium | Accept | Phase 4 docs inventory |
| 9 | Exact word-count recomputation should be added | High | Reject | Outside #25; preserve #23/current metadata behavior |
| 10 | Change quota/mutation-on-view policy | Medium | Reject | Existing approved lazy endpoint behavior; business scope not authorized |

### Whole-Plan Consistency Sweep

- Files reread: `plan.md` and all four phase files.
- Decision deltas checked: role-aware payload, API-runner commands, replay gate, CAS persistence, log redaction, focused renderer, docs list.
- Reconciled stale references: 12.
- Unresolved contradictions: 0.

## Validation Log

### Session 1 — 2026-07-13

**Trigger:** dependency-aware TDD plan validation after red-team. **Questions asked:** 0; issue #22/#25 already fixes all material product decisions.

### Verification Results

- Tier: Standard (Fact Checker + Contract Verifier).
- Claims checked: 40.
- Verified: 40 | Failed: 0 | Unverified: 0 after corrections.
- Empirical command check: API workspace `tsx` runner executed contracts and web tests successfully; contracts/web workspace runners failed and were removed.
- Consumers verified: generated parser, rewrite service/cache/persistence, submission replay, public schemas, API client, display model, renderer, parent result component, collocation helpers.

### Confirmed Decisions

- Public API and persistence remain `fullEssayRewrite: string`.
- Internal model payload is exact-length, role-aware, task-specific, and heading-free.
- Invalid cache regenerates; valid legacy replay retains existing collocation/metadata gates.
- #23 exact head ancestry is mandatory before any RED/source edit.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-validate-four-paragraph-generated-response.md`, `phase-03-enforce-rewrite-cache-and-persistence-structure.md`, `phase-04-render-and-verify-four-paragraph-results.md`.
- Decision deltas checked: 7.
- Reconciled stale references: 0 remaining.
- Unresolved contradictions: 0.

## Unresolved Questions

None. Dependency timing is a blocker, not a design question.

<!-- slug: guarantee-four-paragraph-improved-essay -->
