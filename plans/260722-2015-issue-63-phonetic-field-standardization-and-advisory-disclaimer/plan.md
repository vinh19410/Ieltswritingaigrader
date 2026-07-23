---
title: "Issue 63 phonetic field standardization and advisory disclaimer"
description: "Standardize pronunciation data on canonical phonetic values, migrate vocabulary cache safely, and remove AI wording from result disclaimers."
status: completed
priority: P1
effort: "8h"
issue: 63
branch: "codex/feat/issue-63-phonetic-standardization"
tags: [feature, frontend, backend, database, api]
blockedBy: []
blocks: []
created: 2026-07-22
---

# Issue 63 phonetic field standardization and advisory disclaimer

## Overview

Create one public pronunciation contract: key `phonetic`, value normalized to exactly one surrounding slash pair. Migrate `vocabulary_cache` without model calls or data loss, normalize grading rewrite collocations at shared boundaries, and apply the approved advisory disclaimer across UI, PDF, and Terms.

## Scope Boundaries

- In scope: shared contract/normalizer, vocabulary prompt/cache/seed, grading rewrite prompt/cache normalization, one-time cache migration, disclaimer consumers, tests, operator docs.
- Out: audio/TTS, grading score logic, feedback content redesign, long-term dual-field compatibility, production migration execution during beta ship.
- Existing vocabulary/pre-seed plans are stale records; current source already implements them. No cross-plan blocker.

## Phases

| # | Phase | Status | Depends on |
|---|---|---|---|
| 1 | [Shared phonetic contract and TDD baseline](./phase-01-start.md) | Completed | None |
| 2 | [Vocabulary and grading API boundaries](./phase-02-vocabulary-contract-and-normalization.md) | Completed | Phase 1 |
| 3 | [Vocabulary cache migration and rollout contract](./phase-03-cache-migration-and-api-boundaries.md) | Completed | Phases 1-2 |
| 4 | [Disclaimer consumers, docs, and regression verification](./phase-04-disclaimer-consumers-and-regression-verification.md) | Completed | Phases 1-3 |

## Acceptance Criteria

- [x] Vietnamese disclaimer equals: “Điểm số và phản hồi chỉ mang tính chất tham khảo. Kết quả IELTS chính thức có thể khác.”
- [x] Old AI-generated disclaimer is absent from active UI/PDF/Terms copy.
- [x] Runtime contracts, prompts, responses, frontend access, and normal fixtures use only `phonetic`.
- [x] Vocabulary lookup and grading collocations return canonical values such as `/fəˈnet.ɪk/` without missing/double slashes.
- [x] Old cache values migrate without regeneration or pronunciation loss; valid existing `phonetic` wins conflicts.
- [x] Migration tooling is dry-run by default, `--apply` gated, validates the full candidate set before writes, uses per-document CAS updates that are resumable/idempotent after interruption, and documents backup-based reversal.
- [x] Focused contract/API/web tests, typecheck, build, and `pnpm run test:ci` pass.
- [x] Active runtime source search is clean; legacy field access remains only in the isolated one-time migration adapter/tests and negative-copy test coverage.

## Rollout

- Beta PR targets `develop`; repository has no automatic beta deploy or beta workflow.
- A push to `main` publishes the strict API image but does not restart production.
- Before stable production deploy: stop and verify seed/writers, snapshot `vocabulary_cache`, run the migration with the immutable SHA image, and verify a zero-update dry-run.
- Production rollout is a manual workflow dispatch with the same full SHA and exact DB confirmation. The workflow independently checks the Compose DB name, migration state, deployed commit, health, and vocabulary lookup; authenticated rewrite replay remains an operator smoke.
- Rollback after `$unset` requires the pre-migration snapshot; code fallback is intentionally not retained.

## Delivery Status

- Implementation, tests, build/typecheck, active-source audit, and durable docs are complete.
- No beta PR, merge, hosted CI run, deploy, or production migration is recorded here.
- Production migration remains a separate, operator-owned maintenance step in the runbook; the official ship pipeline does not execute it.

## Open Questions

None.

## Red Team Review

### Session — 2026-07-22

**Findings:** 7 deduplicated; all evidence-backed findings applied (some modified to preserve scope).

| # | Finding | Severity | Disposition | Applied to |
|---|---|---|---|---|
| 1 | Batch migration overpromised atomicity | High/Critical | Accept (modified) | Plan + Phase 3 |
| 2 | Writer race between preflight and apply | High | Accept (modified) | Plan + Phase 3 |
| 3 | Destructive CLI lacks target binding | High | Accept | Phase 3 |
| 4 | Production image command unspecified | High | Accept | Phase 3 |
| 5 | Malformed rewrite cache reaches `.trim()` | High | Accept | Phases 1-2 |
| 6 | Submission replay consumer/test omitted | High | Accept | Phase 2 |
| 7 | PDF fallback direct tests omitted | Medium | Accept | Phase 4 |

The full-collection transaction suggestion was not adopted as a blanket requirement: Mongo deployment capability and transaction duration were not verified. Per-document atomic CAS, resumable rerun, complete preflight, and post-check preserve data without adding an unverified infrastructure dependency. The user-confirmed single `phonetic` contract and no-runtime-fallback decision are unchanged.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-vocabulary-contract-and-normalization.md`, `phase-03-cache-migration-and-api-boundaries.md`, `phase-04-disclaimer-consumers-and-regression-verification.md`
- Decision deltas checked: 7
- Reconciled stale references: 9 (atomicity wording, writer order, target binding, production command, cache replay, PDF fallback)
- Unresolved contradictions: 0

## Validation Log

### Session 1 — 2026-07-22

**Trigger:** Mandatory post-red-team validation before autonomous cook.

#### Verification Results

- **Tier:** Standard (Fact Checker + Contract Verifier)
- **Claims checked:** 32
- **Verified:** 32 | **Failed:** 0 | **Unverified:** 0
- **Evidence:** vocabulary contract/prompt/service/seed, grading parser/cache/replay paths, PDF/locale/Terms consumers, Docker build output, package scripts, and runbook paths were re-read against source.

#### Questions & Answers

0. No interview questions. Issue #63 contains accepted user decisions and explicitly records `None` for unresolved questions; `--ship --beta` authorizes autonomous execution.

#### Confirmed Decisions

- `phonetic` is the sole runtime/public pronunciation field.
- Values are normalized to one slash pair and invalid values fail closed.
- Migration preserves data, uses dry-run/apply, valid `phonetic` wins, and production execution remains operator-owned.
- Disclaimer copy is synchronized without AI-source wording.

### Whole-Plan Consistency Sweep

- Files reread: plan.md and all four phase files after red-team edits.
- Stale terms/paths/contracts searched: legacy atomicity promise, writer order, command path, replay caller, PDF fallback coverage.
- Unresolved contradictions: 0.
