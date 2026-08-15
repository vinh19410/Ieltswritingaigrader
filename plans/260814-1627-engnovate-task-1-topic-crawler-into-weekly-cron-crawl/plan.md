---
title: "Engnovate Task 1 topic crawler into weekly cron crawl"
description: "Add engnovate.com IELTS Task 1 topics as a third crawl segment in the weekly writing-question cron, incremental via modified_after watermark on crawl_runs"
status: pending
priority: P1
effort: 11h
branch: develop
issue: 194
tags: [crawler, writing-questions, cron, engnovate]
created: 2026-08-14
---

# Engnovate Task 1 topic crawler into weekly cron crawl

## Overview

The weekly `@Cron('0 3 * * 1')` writing-question crawl (`apps/api/src/scheduler/crawl-writing-questions.scheduler.ts:19`) currently ingests only YouPass Task 1+2. This plan adds engnovate.com's `ugc_iwt1_topic` WordPress REST endpoint (19,459 topics, ~16 new/day, text-only, no taxonomy/images — verified by direct probe, see `reports/research-engnovate-source.md`) as a third crawl segment feeding the same draft-import pipeline, with per-source fault isolation and an incremental `modified_after` watermark persisted on `crawl_runs`.

Design decisions are LOCKED (advisory-reviewed + probe-verified); do not re-litigate. Probe correction (2026-08-14, re-verified twice): an out-of-range page returns HTTP **400** `rest_post_invalid_page_number` (NOT 200-with-data), and a 0-item filtered result returns HTTP 200 `[]`. Consequences baked into Phase 1: the page loop is bounded by `maxPages`, and an HTTP 400 on page > 1 (exact-multiple-of-`per_page` boundary) is treated as a clean end-of-pagination stop while a page-1 400 fails loud. Politeness delay + retry backoff are mandatory (rapid probing hit 429 in one session).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Weekly cron imports engnovate Task 1 drafts alongside youpass, zero manual steps | P1 |
| 2 | Incremental weekly crawl via watermark (NOT full 195-page crawl); first run backfill capped at 10 pages ≈ 1000 newest | P1 |
| 3 | Per-source fault isolation: one source failing never blocks the other's import; both failing fails the run | P1 |
| 4 | Invariants preserved: draft-only ($setOnInsert), contentHash dedupe, mutex, crawl_runs append-only, never auto-publish/archive | P1 |
| 5 | Type classified from prompt text into existing TYPE_LABEL_MAP vocabulary (+ new `letter`) | P2 |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Engnovate crawler module, entity decoder, type classifier](./phase-01-start.md) (4h) | Pending |
| 2 | [Weekly cron integration: orchestrator segments, watermark, CLI flag, admin surfacing](./phase-02-weekly-cron-integration-orchestrator-segments-watermark-cli-flag-admin-surfacing.md) (7h) | Pending |

Phase 2 depends on Phase 1 (imports `crawlEngnovate` + extracted `ImporterRecord`). No file overlap: Phase 1 owns `crawl-engnovate*.ts`, `importer-record.ts`, `crawl-youpass.ts` (re-export), `fetch-json-with-retry.ts` (source-label param), contracts `TYPE_LABEL_MAP`; Phase 2 owns service/summary/command/admin-mapper/tests/docs.

## Success Criteria

- [ ] Weekly cron (and admin button + CLI, which share `runCrawl`) import engnovate Task 1 drafts with `sourceName` `engnovate-scheduled` / `engnovate-cli-manual` / `engnovate-admin-manual`
- [ ] Engnovate segment is incremental: `modified_after` watermark read from `crawl_runs` (validated, 20-doc scan), advanced only on successful segment + apply + confident end-of-pagination (`endedBy === 'exhausted'`); a capped crawl leaves the watermark so the backlog converges; 0-record weeks are normal successes
- [ ] Failure-mode matrix (phase 2) holds and is test-pinned, including total-zero abort, both-failed rethrow, cap-no-advance, and watermark-read degradation
- [ ] Full suite `pnpm --filter @writebuddy/api test` + `typecheck` + contracts build green
- [ ] First real run observable: dry-run shows engnovate counts; apply produces drafts in `/admin/questions`

## Open Questions

1. **Admin-queue impact**: first apply run creates ~1000 engnovate drafts (10-page cap) on top of current weekly youpass volume — acceptable for the review queue, or lower the default cap before the first scheduled run? (Curation is intentionally recent-first; older backlog never ingested.)
2. **Engnovate junk rate**: if UGC empties push invalid-rate past the 20% guard on the first real run, the engnovate import will fail every week until a pre-filter is added — decide after observing run 1 (follow-up, not this plan).
3. **Admin UI surfacing**: the crawl-status DTO gains optional per-source `sources`, but no web panel change is planned here — confirm whether the admin page should render it (web change out of scope).

## Unresolved Questions

None beyond the open questions above.

## Red Team Review

### Session — 2026-08-14
**Reviewers:** Security Adversary + Assumption Destroyer (both with Fact Checker role; 2-phase plan → Light tier)
**Fact-check:** 29 claims sampled → 27 VERIFIED, 2 partial-FAILED (getLastRun `.next()` vs `.toArray()` citation; call-site count 4 not 5) — both folded into findings 5/13 below.
**Findings:** 13 merged from 16 raw (dedup) — 12 accepted (9 as-suggested, 3 scoped/modified), 1 accepted-as-documented-residual. 0 rejected.

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `deriveTitle` returned `''` for >120-char no-space prompts → deterministic 20%-guard abort | Critical | Accept | Phase 1 (hard-cut fallback + test 4) |
| 2 | Watermark advanced on maxPages cap / ambiguous end → permanent silent data loss | High | Accept | Phase 1+2 (`endedBy` result type; advance only on `exhausted`; tests 6/12) |
| 3 | Watermark DB read not fault-isolated → engnovate read failure kills youpass week | High | Accept | Phase 2 (try/catch → capped backfill; matrix row; test 13) |
| 4 | Pseudocode lacked `if (!error)` guards + null-safe perTask → contradicted failure-mode matrix | High | Accept | Phase 2 (guards, `??=` merge, `?.length ?? 0`; tests 4/5) |
| 5 | Fake mongo `find(undefined)` crashes ALL service tests; stale getLastRun citation | High | Accept | Phase 2 (`find(filter = {})`, chainable + actually-sorting fake, citation fixed) |
| 6 | Unbounded UGC content + decoder emitted lone surrogates/control chars | High | Accept (scoped: crawler-side skip >10k + decoder rejects; no importer schema change) | Phase 1 |
| 7 | Poisoned watermark never self-heals | Medium | Accept | Phase 2 (Date.parse validation, skip+warn; test 14) |
| 8 | `--engnovate-max-pages` unbounded → mutex pinned for hours | Medium | Accept | Phase 2 (validate 1..200) |
| 9 | Politeness delay not shrinkable in tests (+10-15s suite) | Medium | Accept | Phase 1 (`setEngnovateDelayMsForTesting`) |
| 10 | Engnovate failures reported with "YouPass" error messages | Medium | Accept | Phase 1 (`sourceLabel` param, default preserves youpass messages; tests 10/14) |
| 11 | Weakened empty-crawl guard lost the only loud zero-signal | Medium | Accept (scoped: asymmetric-zero `logger.warn`; matrix semantics kept) | Phase 2 |
| 12 | Stub misroute could hide behind 0-record numerics; no error-status test helper | Medium | Accept | Phase 2 (L231 URL-capture assertion, `jsonError` helper) |
| 13 | "Coverage guaranteed" claim wrong at 10-doc scan threshold (≈1120 > 1000 cap) | Medium | Accept (modified: 20-doc scan + convergent-cap wording instead of "guaranteed") | Phase 2 |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-…-admin-surfacing.md
- Decision deltas checked: 9 (endedBy return shape; watermark advance rule; watermark read isolation + validation + 20-doc scan; import-segment guards + `??=`; null-safe perTask; deriveTitle fallback; oversized-prompt skip; sourceLabel in helper; capped flag in DTO/matrix/CLI)
- Reconciled stale references: 6 (return type `ImporterRecord[]` → `EngnovateCrawlResult`; "10 runs"/"10-doc" → 20; "5 call sites" → 4+2; `getLastRun` chain citation; youpass-message backward-compat note; DELAY_MS constant → mutable delayMs)
- Unresolved contradictions: 0
