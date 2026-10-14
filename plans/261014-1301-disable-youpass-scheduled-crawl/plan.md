---
title: "Disable YouPass scheduled crawl job"
description: "Stop the weekly in-process cron that crawls YouPass into draft questions; keep CLI and admin manual scan working."
status: pending
priority: P2
effort: 0.5h
issue: 273
branch: develop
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
| 1 | [Remove scheduler + update docs](./phase-01-remove-youpass-cron-and-update-docs.md) | Pending |
| 2 | [Verify suites + post-deploy check](./phase-02-verify-and-post-deploy-check.md) | Pending |

## Key files

- Delete: `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts`
- Modify: `apps/api/src/scheduler/scheduler.module.ts`
- Modify: `docs/deployment-guide.md`, `README.md`

## Acceptance criteria

- `grep -rn "CrawlWritingQuestionsScheduler\|youpass-scheduled" apps/api/src` returns nothing.
- `pnpm --filter @writebuddy/api typecheck`, `pnpm --filter @writebuddy/api test`, `pnpm run check` pass.
- API boots locally; admin manual scan still returns `202` / `409` as before.
- Docs no longer claim a weekly cron exists.

## Unresolved questions

- Is the job being turned off permanently (deletion as planned), or does the user want an env toggle to
  re-enable it without a deploy?
