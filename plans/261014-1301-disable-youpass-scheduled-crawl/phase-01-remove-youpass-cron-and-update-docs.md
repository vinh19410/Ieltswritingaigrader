---
phase: 1
title: "Remove scheduler + update docs"
status: completed
priority: P2
effort: "0.25h"
dependencies: []
---

# Phase 1: Remove scheduler + update docs

## Goal
The weekly YouPass cron is no longer registered in the API process, and docs reflect that.

## Files to Create / Modify
- Delete `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts`.
- Modify `apps/api/src/scheduler/scheduler.module.ts`: drop the `CrawlWritingQuestionsScheduler`
  import/provider and the `WritingQuestionCrawlerModule` import (`AdminModule` and `CommandsModule` import it themselves,
  so admin scan and CLI keep the same service).
- Modify `docs/deployment-guide.md` "Scheduled Crawl (Writing Questions)" (and lines 317, 331): state the weekly cron was
  disabled on 2026-10-14; crawl now runs only via CLI and admin manual scan; drop the "Scheduler"
  executable-owner link; keep the mutex/single-instance and backup guidance (still true for manual runs).
  Rename the section to "Writing Question Crawl".
- Modify `docs/docker-hub-vps-deploy-runbook.md:166`: update "scheduled/manual crawl" to "manual crawl".
- Modify `README.md:160`: remove the weekly `@Cron` claim; keep CLI + manual button description.
- Modify comments in `apps/api/src/writing-question-crawler/writing-question-crawler.module.ts:1-2` and `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts:64-66,77-78` so they no longer claim a weekly `@Cron` scheduler is an active consumer.
<!-- Updated: Validation & Red-Team Session 1 - include residual doc/comment references to scheduled cron -->

## Steps
1. `grep -rn "WritingQuestionCrawlerModule\|CrawlWritingQuestionsService" apps/api/src/scheduler` to
   confirm only the crawl scheduler depends on the crawler module inside `SchedulerModule`.
2. Delete the scheduler file and edit the module.
3. Update the two docs.
4. Leave historical `plans/` files untouched (stateful records).

## Verification
- `grep -rn "CrawlWritingQuestionsScheduler\|youpass-scheduled" apps/api/src docs README.md` → empty.
- `pnpm --filter @writebuddy/api typecheck` passes.

## Risk / Rollback
- Risk: low; no other code references the class.
- Rollback: `git revert` the commit and redeploy.
