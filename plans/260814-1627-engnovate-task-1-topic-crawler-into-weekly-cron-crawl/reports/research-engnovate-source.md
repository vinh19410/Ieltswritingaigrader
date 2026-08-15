# Research: Engnovate Task 1 source + existing crawler architecture

Date: 2026-08-14. Method: direct curl probes against engnovate.com WP REST API + Explore scout of `apps/api`.

## Source: engnovate.com (verified by direct probe)

- Site is WordPress with WP REST API open. Custom post type discovered via `/wp-json/wp/v2/types`:
  - `ugc_iwt1_topic` — "User Written IELTS Writing Task 1 Topics", rest_base `ugc_iwt1_topic`
  - Related: `ugc_iwt1_essay` (essays per topic — NOT in scope)
- Endpoint: `GET https://engnovate.com/wp-json/wp/v2/ugc_iwt1_topic?per_page=100&page=N`
  - `x-wp-total: 19459`, `x-wp-totalpages: 195` at per_page=100 (verified via HEAD)
  - `link: <...page=2>; rel="next"` pagination header available
  - Default orderby = date desc (newest first)
- Item shape (verified sample):
  - `id` (int, e.g. 3214880), `date` (ISO, e.g. "2026-08-14T15:36:15")
  - `link` — canonical topic URL (slug includes uuid suffix)
  - `title.rendered` — contains the FULL prompt text (HTML-entity encoded; needs decode + whitespace normalization)
  - `content.rendered` — EMPTY string
  - `featured_media: None`, `tags: None`, `categories: None` — verified on chart-type topics too
- NO taxonomy is exposed for this post type (`/wp-json/wp/v2/taxonomies?type=ugc_iwt1_topic` → empty)
- NO chart images anywhere: detail-page HTML contains only site logos (verified by img-tag scan of a letter topic). Topics are TEXT-ONLY prompts.
- Site's own type filters (Bar Chart, Line Graph, Table, Pie Chart, Process Diagram, Map, Multiple Graphs, Letter) exist as archive filter pages but are NOT REST-queryable.
- robots.txt: only `Disallow: /wp-admin/` — `/wp-json/` crawl allowed.
- Type must be derived heuristically from prompt text (e.g. "The pie chart below shows…", "Write a letter…", "The table below…"). Multi-signal prompts (pie + bar mentioned) → `mixed` per existing vocabulary.
- WP standard `after=` / `modified_after=` date filters available for incremental crawl if chosen.
- Volume: ~16 new topics/day (user-generated, dates on recent items are dense).

## Existing pipeline (scout, file:line verified)

- Cron: `apps/api/src/scheduler/crawl-writing-questions.scheduler.ts:19` — `@Cron('0 3 * * 1')` calls `runCrawl({apply:true, source:'youpass-scheduled'})`; swallows `ConcurrentCrawlError`.
- Orchestrator: `crawl-writing-questions.service.ts` — in-process mutex (`this.running`), crawls task1+task2 SEQUENTIALLY, merges arrays, `guardEmptyCrawl`, `enrichWithR2Images` (only touches `cms.youpass.vn` hostnames — no-op for other sources), `runWritingQuestionImportRecords` upsert, `findOrphanCandidates`, persists `crawl_runs` summary (append-only).
- Crawler contract: `ImporterRecord` at `crawl-youpass.ts:82-96`: `{title, prompt, type, topic?, task:'task1'|'task2', imageUrl?, sourceImageUrl?, sourceUrl, tags[]}`. NO formal source-crawler interface — orchestrator imports `crawlYoupass` + configs directly.
- YouPass crawler: JSON REST API `https://api.youpass.vn/v1/public/quizzes/list/7/3/{page}/true/{task}/null/null/null`, page size 20, 500ms inter-page sleep, `fetchJsonWithRetry` (3 retries, 1s/2s/4s backoff, hard-fail on 403/non-JSON = Cloudflare block). `YoupassSourceBlockedError`.
- Dedupe: `contentHash` = sha256 of `{imageUrl: sourceImageUrl ?? imageUrl, prompt, sourceUrl, task, title, type}` (whitespace-normalized) — `create-writing-question-content-hash.ts:13-22`. Cross-source collisions impossible (sourceUrl differs).
- Upsert: collection `writing_questions`, filter `{contentHash}`, `$setOnInsert` sets `status:'draft'` (never auto-publishes). `sourceName` is a FREE STRING (zod `min(1)`), set per-import-run from `RunCrawlOptions.source` — current values: `youpass-scheduled`, `cli-manual`, `admin-manual`. Stored per-doc (`build-writing-question-document.ts:41`), surfaced optional in admin contracts.
- `normalize-writing-question-record.ts` accepts key aliases (`prompt|question|questionText|description`, `sourceUrl|url`, `title|name`, `type|questionType|category`), keeps `rawPayload`.
- `type` field: free string; `packages/contracts/src/writing-question-contracts.ts:26` `TYPE_LABEL_MAP` covers 'bar chart','line graph','pie chart','table','map','process','mixed','unknown' + Task 2 types; `getTypeLabel` falls back to capitalize-first-letter for unknown values.
- Tests: `node:test` runner (`node --import tsx --test`), pattern = stub `globalThis.fetch` routing by URL segments + fake in-memory MongoClient + fake image-pipeline factory + `setYoupassRetryDelaysMsForTesting` to shrink backoff. Existing service test's fetch stub matches ANY fetch — adding engnovate fetches without updating the stub will misroute.
- CLI: `crawl-writing-questions` (`-a/--apply`, `-s/--source`, `-o/--output`), `crawl-youpass`, `crawl-youpass-task2`, `import`. Registered in `commands.module.ts`.
- Crawler env/config: NONE — URLs/page-size/delay hardcoded per crawler file; no crawler env exists.

## Design forks (for planner + kongming)

1. **Full weekly crawl vs incremental**: 195 pages × (fetch + 500ms) ≈ 2-4 min/week, idempotent upserts. Incremental via `after=` needs watermark storage. KISS → full crawl; flag 19.5k-draft admin-queue impact as open question (cap option: `--pages`/env for initial backfill).
2. **sourceName semantics**: orchestrator applies ONE `sourceName` per import call. Options: (A) run `runWritingQuestionImportRecords` once per source segment within one `runCrawl` (no importer core change; merged counts in summary; `perTask` array already free-form); (B) per-record `sourceName` override (touches importer core contract). Recommend A.
3. **Type heuristic**: pure-function keyword classifier in the new crawler module → maps to existing TYPE_LABEL_MAP vocabulary; 'letter' needs a TYPE_LABEL_MAP entry (trivial; fallback capitalize already works without it, but explicit entry is cleaner).
4. **ImporterRecord location**: currently exported from `crawl-youpass.ts`; new crawler importing a type from a sibling source module is a smell → extract to shared `importer-record.ts` (or keep import; planner decides, prefer extraction only if cheap).
5. **Empty-crawl guard wording + perTask summary**: extend for 3 crawl segments (youpass t1, youpass t2, engnovate t1).

## Cross-plan scan

- `260814-1418-task-2-logic-analysis...` (issue #189), `260814-1528-writing-guide-...` (issue #191): grading/writing-guide area, zero file overlap with crawler module. No blockedBy/blocks relationships.

## Corrections (2026-08-14, post-planner verification)

- Out-of-range page (page=999, with/without modified_after) returns HTTP **400** `rest_post_invalid_page_number` — NOT 200-with-data as a planner-session draft claimed. Verified twice via curl.
- 0-item filtered result (future modified_after) returns HTTP 200 `[]`.
- Boundary consequence: result sets that are exact multiples of per_page=100 end with a 400 on the next page → caller must treat page>1 HTTP 400 as clean end-of-pagination.
- 429 rate-limit observed once during a rapid probing session; not reproduced in later sessions (weekly cadence + 500ms/page should stay well under it).
