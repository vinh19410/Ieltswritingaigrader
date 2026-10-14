# Disable YouPass Scheduled Crawl Job (Issue #273)

- **Date:** 2026-10-14
- **Issue:** #273
- **Branch:** `feat/273-disable-youpass-scheduled-crawl`
- **Plan:** `plans/261014-1301-disable-youpass-scheduled-crawl/plan.md`

## Summary
Removed the weekly in-process `@Cron('0 3 * * 1')` scheduler (`CrawlWritingQuestionsScheduler`) that automatically crawled YouPass Task 1/2 questions into `draft` records with `source: 'youpass-scheduled'`. On-demand crawling via CLI (`crawl:writing-questions`) and the `/admin/questions` "Quét thủ công" button (`POST /admin/questions/crawl`) remains intact.

## Key Changes & Decisions
- Deleted `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts` and removed its registration + `WritingQuestionCrawlerModule` import from `SchedulerModule` (`apps/api/src/scheduler/scheduler.module.ts`).
- Verified `AdminModule` and `CommandsModule` import `WritingQuestionCrawlerModule` directly, keeping `CrawlWritingQuestionsService` and its in-process concurrency guard unchanged for manual and CLI runs.
- Updated `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`, `README.md`, and crawler module/service comments so no documentation or code comment claims an active weekly cron.
- Chose clean deletion over an env toggle per plan non-goals; re-enabling is a clean `git revert`.
