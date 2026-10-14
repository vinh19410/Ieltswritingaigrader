---
title: Plan to disable youpass-scheduled weekly crawl
date: 2026-10-14
summary: "Planned removal of the weekly YouPass crawl cron; issue #273"
---

# Plan to disable youpass-scheduled weekly crawl

## What happened
Planned turning off the weekly in-process cron (`@Cron('0 3 * * 1')`) that crawls YouPass into draft questions with `source: 'youpass-scheduled'`. Plan: `plans/261014-1301-disable-youpass-scheduled-crawl/`, issue #273.

## Decision
Delete `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts` and its registration in `scheduler.module.ts` instead of adding an env flag. CLI `crawl:writing-questions` and the admin manual scan are unaffected because `AdminModule` and `CommandsModule` import `WritingQuestionCrawlerModule` themselves. Re-enabling means a `git revert`.

## Next steps
- Confirm with the user: permanent removal or env toggle.
- Execute with `/ak:cook`, update deployment-guide and README, verify no new `youpass-scheduled` crawl_runs after the next Monday 03:00.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
