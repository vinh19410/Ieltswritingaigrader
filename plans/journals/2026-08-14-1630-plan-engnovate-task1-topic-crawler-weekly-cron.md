# Plan: Engnovate Task 1 topic crawler into weekly cron crawl

- **Date:** 2026-08-14
- **Plan:** `plans/260814-1627-engnovate-task-1-topic-crawler-into-weekly-cron-crawl/`
- **Issue:** [#194](https://github.com/vinh19410/Ieltswritingaigrader/issues/194) (label `ready to review`)
- **Mode:** ak:plan hard + `--github --advice` (kongming supervision, 2 checkpoints)
- **Status:** Plan ready for review; not implemented

## What was decided

Add engnovate.com Task 1 topics (WP REST `ugc_iwt1_topic`, 19.5k text-only UGC prompts, ~16/day) as a third segment in the weekly `@Cron` crawl, sharing `CrawlWritingQuestionsService.runCrawl` (cron + CLI + admin button inherit automatically).

Key locked decisions:

1. **Incremental, not full**: `modified_after` watermark on `crawl_runs` (kongming overturned my initial full-crawl lean — right call: 195 pages weekly for ~112 new items is waste). First run = capped backfill (10 pages ≈ 1000 newest).
2. **Watermark advances only on `endedBy === 'exhausted'`** — red team caught that advancing on the maxPages cap permanently skips a >1000-item backlog (bulk-edit wave) with green summaries.
3. **Per-source fault isolation** with two import calls + derived sourceNames (`engnovate-scheduled` etc.); engnovate 0-records is a normal incremental week; both-zero still aborts.
4. Type via keyword classifier into existing `TYPE_LABEL_MAP` + `letter`.
5. `ImporterRecord` extracted to shared module; `fetchJsonWithRetry` gains message-only `sourceLabel` param.

## Lessons

- **Planner probe claims must be re-verified**: planner asserted "out-of-range page returns 200 with data" — actual behavior is HTTP 400 `rest_post_invalid_page_number` (verified twice). The real edge is the opposite: exact-multiple-of-100 result sets end with a 400 that would fail the segment. Direct curl re-verification before baking claims into design is non-negotiable.
- **Red team earned its cost**: 1 Critical (deriveTitle returning empty string on no-space prompts → deterministic 20%-guard abort) + 4 High (watermark data loss, read isolation, pseudocode/matrix contradiction, fake-mongo crash on every existing test) — all in a plan that looked finished.
- **Message-byte compatibility matters**: parameterizing the fetch helper's error text keeps youpass assertions untouched while fixing engnovate misattribution ("YouPass có thể đã bật Cloudflare" on an engnovate failure would misdirect an incident).

## Open items (user decisions)

1. ~1000 drafts hit `/admin/questions` on first apply — cap acceptable?
2. UGC junk vs 20% invalid-rate guard — observe run 1.
3. Admin web rendering of new `sources` DTO field — deferred, confirm if wanted.

## Next

`/ak:cook plans/260814-1627-engnovate-task-1-topic-crawler-into-weekly-cron-crawl/plan.md`
