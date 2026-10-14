---
title: "Disable YouPass scheduled crawl job"
description: "Stop the weekly in-process cron that crawls YouPass into draft questions; keep CLI and admin manual scan working."
status: completed
priority: P2
effort: 0.5h
issue: 273
branch: feat/273-disable-youpass-scheduled-crawl
tags: [api, scheduler, docs]
blockedBy: []
blocks: []
created: 2026-10-14
---

# Disable YouPass scheduled crawl job

## Overview

The API process runs a weekly cron (`@Cron('0 3 * * 1')`, 03:00 every Monday) that calls
`CrawlWritingQuestionsService.runCrawl({ apply: true, source: 'youpass-scheduled' })` and upserts
YouPass Task 1/2 questions as `draft`. The request is to turn this job off.

Scout facts:

- Cron owner: `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts`, registered only in
  `apps/api/src/scheduler/scheduler.module.ts` (provider + `WritingQuestionCrawlerModule` import).
- No test file references `CrawlWritingQuestionsScheduler` or `weeklyCrawl`.
- The same `CrawlWritingQuestionsService` also backs the CLI `crawl:writing-questions` and the admin
  "Quét thủ công" button (`POST /admin/questions/crawl`); both import the crawler module on their own
  paths, so removing the scheduler does not affect them.
- The Engnovate cron integration plan (`plans/260814-1627-...`) is not implemented in `src`, so no
  other source rides this cron.
- Docs describing the cron: `docs/deployment-guide.md` "Scheduled Crawl (Writing Questions)" and
  `README.md:160`.

## Outcome / Constraints / Non-goals

- **Outcome**: after deploy, no automatic YouPass crawl runs; no new `crawl_runs` records with
  `source: 'youpass-scheduled'` appear after the next Monday 03:00.
- **Constraints**: CLI command and admin manual scan keep working unchanged; the in-process mutex in
  `CrawlWritingQuestionsService` stays (it still guards CLI vs manual overlap); `ExpireOrdersScheduler`
  and `SubscriptionLifecycleScheduler` untouched.
- **Non-goals**: no env-flag toggle (re-enabling is a `git revert` of this change); no deletion of
  existing `crawl_runs` history or drafted questions; no change to crawler/importer code or the
  `source` string contract.

## Approach

Delete the scheduler class and its registration (rather than commenting out `@Cron` or adding a
feature flag). This is the smallest change that guarantees the job cannot fire, and git history keeps
the implementation for a clean revert.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Remove scheduler + update docs](./phase-01-remove-youpass-cron-and-update-docs.md) | Completed |
| 2 | [Verify suites + post-deploy check](./phase-02-verify-and-post-deploy-check.md) | Completed |

## Key files

- Delete: `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts`
- Modify: `apps/api/src/scheduler/scheduler.module.ts`
- Modify: `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`, `README.md`, `apps/api/src/writing-question-crawler/writing-question-crawler.module.ts`, `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts`

## Acceptance criteria

- `grep -rn "CrawlWritingQuestionsScheduler\|youpass-scheduled" apps/api/src` returns nothing.
- `pnpm --filter @writebuddy/api typecheck`, `pnpm --filter @writebuddy/api test`, `pnpm run check` pass.
- API boots locally; admin manual scan still returns `202` / `409` as before.
- Docs no longer claim a weekly cron exists.

## Unresolved questions

- None (permanent deletion locked via Non-goals; re-enabling is a `git revert` + deploy).

## Validation Log

### Session — 2026-10-14

#### Verification Results
- **Tier:** Light (Fact Checker)
- **Claims checked:** 8
- **Verified:** 8 | **Failed:** 0 | **Unverified:** 0

1. `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts:19-25` (`@Cron('0 3 * * 1')`, `source: 'youpass-scheduled'`) — VERIFIED
2. `apps/api/src/scheduler/scheduler.module.ts:4,7,10-11` (`WritingQuestionCrawlerModule`, `CrawlWritingQuestionsScheduler`) — VERIFIED
3. `apps/api/src/admin/admin.module.ts:5,22` (`AdminModule` imports `WritingQuestionCrawlerModule` independently) — VERIFIED
4. `apps/api/src/commands/commands.module.ts:13,25` (`CommandsModule` imports `WritingQuestionCrawlerModule` independently) — VERIFIED
5. `apps/api/src/scheduler/expire-orders.scheduler.ts:7,12` and `apps/api/src/scheduler/subscription-lifecycle.scheduler.ts:9,19,30,63` remain in `SchedulerModule` — VERIFIED
6. `docs/deployment-guide.md:286-298` ("Scheduled Crawl (Writing Questions)" + Scheduler owner link at line 295) — VERIFIED
7. `README.md:160` (weekly in-process `@Cron` job description) — VERIFIED
8. Zero test references to `CrawlWritingQuestionsScheduler` or `weeklyCrawl` — VERIFIED

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-remove-youpass-cron-and-update-docs.md`, `phase-02-verify-and-post-deploy-check.md`
- Decision deltas checked: 2 (permanent deletion confirmed; secondary doc/comment references included in Phase 1)
- Reconciled stale references: 2
- Unresolved contradictions: 0

## Red Team Review

### Session — 2026-10-14
**Findings:** 1 (1 accepted, 0 rejected)
**Severity breakdown:** 0 Critical, 0 High, 1 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Residual "scheduled/weekly cron" claims in `docs/deployment-guide.md:317,331`, `docs/docker-hub-vps-deploy-runbook.md:166`, and crawler module/service comments (`writing-question-crawler.module.ts:1-2`, `crawl-writing-questions.service.ts:65,77`) | Medium | Accept | Phase 1 |

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-remove-youpass-cron-and-update-docs.md`, `phase-02-verify-and-post-deploy-check.md`
- Decision deltas checked: 1
- Reconciled stale references: 1
- Unresolved contradictions: 0
