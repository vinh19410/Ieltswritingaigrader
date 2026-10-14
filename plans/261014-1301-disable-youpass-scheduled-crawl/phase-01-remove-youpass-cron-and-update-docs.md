---
phase: 1
title: "Remove scheduler + update docs"
status: pending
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
- Modify `docs/deployment-guide.md` "Scheduled Crawl (Writing Questions)": state the weekly cron was
  disabled on 2026-10-14; crawl now runs only via CLI and admin manual scan; drop the "Scheduler"
  executable-owner link; keep the mutex/single-instance and backup guidance (still true for manual runs).
  Rename the section to "Writing Question Crawl" if the heading no longer fits.
- Modify `README.md:160`: remove the weekly `@Cron` claim; keep CLI + manual button description.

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
