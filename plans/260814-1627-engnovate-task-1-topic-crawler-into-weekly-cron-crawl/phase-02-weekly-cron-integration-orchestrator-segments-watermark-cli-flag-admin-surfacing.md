---
title: "Phase 2: Weekly cron integration: orchestrator segments, watermark, CLI flag, admin surfacing"
phase: 2
status: todo
priority: P1
effort: 6h
dependencies: phase-01-start.md
---

# Phase 2: Weekly cron integration: orchestrator segments, watermark, CLI flag, admin surfacing

## Overview

Wires `crawlEngnovate` (built in Phase 1) into `CrawlWritingQuestionsService.runCrawl` as a third crawl segment with its own import call and per-source fault isolation, adds the `modified_after` watermark persisted on `crawl_runs`, the `--engnovate-max-pages` CLI flag, and surfaces per-source status in the admin crawl-status DTO. The weekly cron (`scheduler/crawl-writing-questions.scheduler.ts`) and the admin "Quét thủ công" button need NO code change — both call `runCrawl` and inherit the new segment automatically.

## Requirements

- [ ] `runCrawl` crawls 3 segments sequentially: youpass task1, youpass task2, engnovate task1 (incremental via watermark)
- [ ] TWO `runWritingQuestionImportRecords` calls: youpass records with `options.source` (unchanged), engnovate records with derived sourceName; each import segment is skipped when its source's crawl already failed (no undefined-array TypeErrors overwriting the original error)
- [ ] Per-source fault isolation: one segment's crawl/import failure logs + marks that source `failed` in the summary; the other source still imports. BOTH failing → run `failed` + rethrow (preserves existing CLI/scheduler contract for total failure). Watermark-read DB failure degrades to capped backfill instead of killing the run
- [ ] Engnovate 0 records = normal (incremental no-changes); total-zero (both crawls succeeded, 0 records combined) still aborts; asymmetric zero (one source 0, other > 0) logs a warning naming the silent source
- [ ] Watermark: read (validated, 20-doc scan) from recent `crawl_runs` docs, advanced (startedAt − 1h) only when the engnovate segment succeeded AND `apply` is true AND `endedBy === 'exhausted'`; a capped crawl leaves the watermark in place and sets `sources.engnovate.capped`
- [ ] Merged `CrawlRunSummary`: summed counts, 3 `perTask` entries, optional `sources` + `watermarks`
- [ ] CLI `--engnovate-max-pages <n>` (default 10, validated 1..200) plumbed through `RunCrawlOptions`
- [ ] Admin `crawlRunSummaryDtoSchema` + mapper carry optional `sources` (sanitized errors, capped flag)
- [ ] All existing service/summary/mapper tests updated and green; new tests per matrix below
- [ ] `docs/deployment-guide.md` crawl section updated

## Architecture

### New runCrawl flow (replaces the single inner try block, `crawl-writing-questions.service.ts:137-204`)

The outer mutex/finally structure (`this.running`, `finally { this.running = false }`, lines 113-219) is UNTOUCHED. The existing inner try/catch (line 137 `try` → line 186 `catch`) is restructured into per-source segments:

```
startedAt, importConfig                                              (unchanged, L128-129)
engnovateWatermark = try { readEngnovateWatermark(dbName) }          (new, BEFORE any crawl)
                     catch { logger.warn; undefined }                (DB read failure must NOT
                                                                      kill the youpass week —
                                                                      fallback = capped backfill,
                                                                      dedupe absorbs the re-read)

// Segment crawls — sequential, polite to both sources
youpassError?:      try { t1 = crawlYoupass(task1Config); t2 = crawlYoupass(task2Config) } catch
engnovateError?:    try { engnovate = crawlEngnovate({ modifiedAfter: engnovateWatermark,
                                                       maxPages: options.engnovateMaxPages }) } catch
                   // engnovate: EngnovateCrawlResult { records, endedBy, skippedOversized }

// Total-zero guard (replaces guardEmptyCrawl call at L149; message updated):
// fires ONLY when BOTH crawls succeeded and combined records === 0
if (!youpassError && !engnovateError && youpassRecords.length + engnovateRecords.length === 0) throw

// Youpass import segment — GUARDED: skipped entirely when the youpass crawl failed
// (records would be undefined; enrichWithR2Images/runWritingQuestionImportRecords
// would TypeError INSIDE the catch and overwrite the real crawl error)
if (!youpassError) try {
  imageStats = enrichWithR2Images(youpassRecords, factory)           (L157, array narrowed)
  guardImageFailureRate(imageStats)                                  (L158)
  youpassResult = runWritingQuestionImportRecords({ ..., sourceName: options.source })   (L161-169)
} catch (e) { youpassError ??= message; logger.error }               // ??=: never overwrite the
                                                                      // original crawl error

// Engnovate import segment — guarded the same way
if (!engnovateError) try {
  engnovateResult = runWritingQuestionImportRecords({ ..., rawRecords: engnovate.records,
                                                      sourceName: deriveEngnovateSourceName(options.source) })
} catch (e) { engnovateError ??= message; logger.error }

// Asymmetric-zero tripwire (loud signal for a silently-restructured source):
// a source that "succeeded" with 0 records while the other read > 0 gets a
// logger.warn naming the source — the summary alone is too quiet (nothing
// consumes it: scheduler logs counts only, admin DTO is pull-based).
if (!youpassError && t1.length + t2.length === 0 && engnovate.records.length > 0) logger.warn(...)
if (!engnovateError && engnovate.records.length === 0 && t1.length + t2.length > 0) logger.warn(...)

// Total failure = both segments in error state
if (youpassError && engnovateError) throw new Error(joined messages)  → lands in the existing
                                                                       inner catch → failed
                                                                       summary + rethrow (L186-204)

// Partial/full success path
orphanCandidates = findOrphanCandidates(client, config,
  [...(youpassResult?.records ?? []), ...(engnovateResult?.records ?? [])])   (single call, L171-175)
summary = buildSummary({ ..., results: [youpassResult?, engnovateResult?].filter(Boolean),
                         perTask: null-safe entries, sources, watermarks })
→ success-path tryWriteRun + return summary                          (L209-214, unchanged shape)
```

**perTask entries (null-safe — crawl variables are undefined when their segment failed):**

```ts
[
  { task: youpassTask1Config.task, source: 'youpass', read: t1?.length ?? 0 },
  { task: youpassTask2Config.task, source: 'youpass', read: t2?.length ?? 0 },
  { task: 'task1', source: 'engnovate', read: engnovate?.records.length ?? 0 },
]
```

**Failure-mode matrix** (the contract the tests must pin):

| youpass segment | engnovate segment | run status | imported | watermark |
|---|---|---|---|---|
| ok (≥1 rec) | ok, endedBy=exhausted | success | both | advanced |
| ok | ok (0 rec — normal) | success | youpass only | advanced (0 records is knowledge: "no changes since watermark") |
| ok | ok, endedBy=**cap** (backlog > maxPages) | success | both (capped slice) | **NOT advanced** (`sources.engnovate.capped: true` + warn log — next run re-reads the remainder; dedupe absorbs overlap) |
| any | watermark READ failed (DB error) | success (degraded) | both | treated as no-watermark → capped backfill; warn log |
| ok | failed | success (partial) | youpass only | NOT written |
| failed | ok | success (partial) | engnovate only | advanced (if endedBy=exhausted) |
| failed | failed | **failed + rethrow** | none | — |
| ok (0 rec) + engnovate ok (0 rec) | | **failed + rethrow** (total-zero guard) | none | — |

Note the deliberate weakening vs today: a silently-empty youpass crawl (source restructure returning 0 without error) while engnovate has records no longer aborts the run — the anomaly is visible as `sources.youpass.read: 0` / `perTask` read counts on the persisted summary. This is the faithful reading of the locked decision ("guard applies to youpass records only; 0+0 still aborts"): the guard's job is detecting a TOTAL false-no-content state.

### Watermark

```ts
const WATERMARK_OVERLAP_MS = 60 * 60 * 1000; // 1h clock-skew safety; contentHash dedupe makes overlap harmless

private async readEngnovateWatermark(dbName: string): Promise<string | undefined> {
  // Scan the last 20 runs (~20 weeks at weekly cadence; CLI dry-runs also
  // insert docs without watermarks, which eat scan slots) instead of only the
  // latest: recent runs may be failed runs or dry-runs that (correctly) did
  // not carry watermarks.
  const docs = await this.client.db(dbName).collection<CrawlRunSummary>(CRAWL_RUNS_COLLECTION)
    .find().sort({ finishedAt: -1 }).limit(20).toArray();
  for (const doc of docs) {
    const wm = doc.watermarks?.engnovate;
    // A poisoned/garbage watermark string would 400 every weekly engnovate
    // fetch (page-1 400 fails loud) and can never self-heal — newer docs only
    // carry watermarks when the segment succeeds, which it never would again.
    // Validate on read; skip + warn-once on unparseable values.
    if (wm && !Number.isNaN(Date.parse(wm))) return wm;
    if (wm) this.logger.warn(`Ignoring unparseable engnovate watermark: ${wm}`);
  }
  return undefined;
}
```

- The watermark read is wrapped in try/catch BY THE CALLER (see flow): a transient Mongo read failure logs a warning and degrades to capped backfill — it must never abort the youpass crawl/import (same best-effort philosophy as `tryWriteRun`, `service.ts:248-256`).
- Note on the chain: `getLastRun` (`service.ts:101-111`) uses `.find().sort().limit(1).next()` — NOT `.toArray()` — and is not covered by the existing test fake; the fake-mongo changes below are new work, not reuse.
- No watermark found → backfill mode: `modifiedAfter` undefined → crawler fetches newest-first capped at `maxPages` (default 10 pages ≈ 1000 records). At the observed ~16 topics/day this covers ~62 days of backlog; the 20-doc scan fails to find a watermark only after ≥20 consecutive watermark-less runs, and even then the worst gap is re-covered because a capped backfill (`endedBy: 'cap'`) does NOT advance the watermark — the next run resumes from the same point until exhausted. Coverage is convergent, not instant; do not claim "guaranteed" beyond this.
- Write: `watermarks: { engnovate: new Date(startedAt.getTime() - WATERMARK_OVERLAP_MS).toISOString() }` on the run doc IFF engnovate segment ok AND `options.apply === true` AND `engnovate.endedBy === 'exhausted'`. Dry-run must not advance — otherwise a later apply run would skip the dry-run's records. Cap must not advance — otherwise >maxPages×100 modified items in one window (bulk-edit wave, spam sweep, >1000 new topics/week) would be silently skipped forever.
- Reads/writes go through the same `crawl_runs` collection. Append-only invariant preserved (insertOne only).

### sourceName derivation (module-local function in the service file)

```ts
// 'youpass-scheduled' -> 'engnovate-scheduled'; 'cli-manual' -> 'engnovate-cli-manual';
// 'admin-manual' -> 'engnovate-admin-manual'; custom '-s' values keep working.
function deriveEngnovateSourceName(source: string): string {
  return source.startsWith('youpass')
    ? `engnovate${source.slice('youpass'.length)}`
    : `engnovate-${source}`;
}
```

`sourceName` is a free string (zod `min(1)`, `normalize-writing-question-record.ts:39`) — no importer/contract change.

### Summary type changes (`crawl-run-summary.ts`)

```ts
export interface CrawlRunPerTaskSummary {
  task: string;
  source?: string;   // NEW, optional — old docs without it stay valid
  read: number;
}

export interface CrawlRunSourceStatus {          // NEW
  status: 'ok' | 'failed';
  read: number;
  capped?: boolean;   // engnovate hit maxPages with data remaining — watermark NOT advanced
  error?: string;
}

export interface CrawlRunSummary {
  // ... existing fields unchanged ...
  sources?: Record<string, CrawlRunSourceStatus>;   // NEW, keys 'youpass' | 'engnovate'
  watermarks?: { engnovate?: string };              // NEW, ISO string
}
```

`BuildSummaryArgs.result?: RunWritingQuestionImportResult` → **`results?: RunWritingQuestionImportResult[]`**; `buildSummary` sums `read/valid/invalid/inserted/updated` across entries (undefined/empty → 0, same as today's failed path). Also pass through `sources?` and `watermarks?`. Call-site inventory for the `result:` → `results:` rename: 4 call sites in `crawl-run-summary.test.ts` (L36, L63, L115, L146) + 2 in the service (`service.ts:176, :193` — the failed-path summary call has no result and stays `results: []`-equivalent/omitted). `perTask` entries from the service (null-safe form in the flow section above).

### CLI (`crawl-writing-questions.command.ts`)

- `CrawlWritingQuestionsOptions` + `engnovateMaxPages?: number`
- New option: `@Option({ flags: '--engnovate-max-pages <pages>', description: 'Max pages for the engnovate incremental/backfill crawl (default 10, ~100/page, hard cap 200)' })`; parser validates an integer in `[1, 200]` and throws otherwise — no upper bound means an operator typo (`100000`) pins the mutex for hours (cron skips, admin button 409s, OOM risk on the unbounded in-memory array) while hammering the third party.
- `run()` passes `engnovateMaxPages` into `runCrawl`; `RunCrawlOptions` gains `engnovateMaxPages?: number`. Scheduler and admin controller don't pass it → default 10 (both files stay untouched).
- `printSummary` prints one line per `summary.sources` entry when present (`source[engnovate]=ok read=12 capped=true`).

### Admin surfacing

`packages/contracts/src/admin-crawl-contracts.ts` (after `crawlRunImageStatsDtoSchema`, L23-29):

```ts
export const crawlRunSourceStatusDtoSchema = z.object({
  status: z.enum(['ok', 'failed']),
  read: z.number(),
  error: z.string().optional(),
})
// inside crawlRunSummaryDtoSchema (L37-51), additive + optional:
  sources: z.record(z.string(), crawlRunSourceStatusDtoSchema).optional(),
```

Zod v4 (repo uses `zod ^4.4.3`): `z.record` takes TWO args (key schema, value schema). Mapper (`admin-crawl-run-mapper.ts:17-33`): copy `summary.sources` mapping each `error` through the existing `sanitizeError` (error messages carry the fetch label + source name, not URLs — the URI-redaction at L15 is a general safety net, not the primary reason to sanitize; `capped` passes through as-is). `watermarks` stays internal (ops detail, not admin-relevant — YAGNI). Old frontends ignore the new optional field; no web change in this plan.

## Related Code Files

| File | Action | Key lines |
|------|--------|-----------|
| `apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts` | edit (core) | L137-204 restructure; L58-62 options; L149 guard; L222-228 guardEmptyCrawl → total-zero |
| `apps/api/src/writing-question-crawler/crawl-run-summary.ts` | edit | L13-16 perTask+source; new interfaces; L48-93 args/builder |
| `apps/api/src/writing-question-crawler/crawl-run-summary.test.ts` | edit | `result:` → `results: [...]` in 4 call sites (L36, L63, L115, L146) + the 2 service call sites; new multi-result/sources/watermarks cases |
| `apps/api/src/writing-question-crawler/crawl-writing-questions.service.test.ts` | edit (large) | fetch stub routing + affected tests (see Test Matrix) |
| `apps/api/src/commands/crawl-writing-questions.command.ts` | edit | options + plumbing + print |
| `packages/contracts/src/admin-crawl-contracts.ts` | edit | sources DTO |
| `apps/api/src/admin/admin-crawl-run-mapper.ts` | edit | sources mapping + sanitize |
| `apps/api/src/admin/admin-crawl-run-mapper.test.ts` | edit | sources cases |
| `docs/deployment-guide.md` | edit | L187-207 crawl section |

NOT touched: `crawl-writing-questions.scheduler.ts`, `admin-writing-questions.controller.ts`, `commands.module.ts`, `writing-question-crawler.module.ts`, importer core (`runWritingQuestion-import.ts`, repository, hash) — verified no signature change reaches them.

## Implementation Steps

1. `crawl-run-summary.ts` type + builder changes per Architecture. Update `crawl-run-summary.test.ts`: mechanical `result: fakeResult()` → `results: [fakeResult()]`; add cases: (a) two results summed (read/valid/invalid/inserted/updated), (b) `sources` + `watermarks` passthrough, (c) empty `results` → zeros.
2. Service: add `engnovateMaxPages?: number` to `RunCrawlOptions`; add `deriveEngnovateSourceName` + `readEngnovateWatermark` (try/catch-wrapped at the call site, Date.parse-validated) + `WATERMARK_OVERLAP_MS`; restructure the inner block per the flow diagram — including the `if (!…Error)` guards around both import segments, `??=` error-merge semantics, null-safe `perTask`, the asymmetric-zero `logger.warn`s, and the `endedBy === 'exhausted'` watermark-advance rule (`capped: true` on the source status otherwise). Keep every existing comment about mutex/finally semantics intact.
3. `guardEmptyCrawl` becomes the total-zero guard: only called when both crawls succeeded; message → `'Crawl returned 0 records across all sources (youpass + engnovate); aborting to avoid a false "no content" state.'`
4. CLI option + plumbing + print line.
5. Contracts + mapper + mapper tests.
6. Service tests per matrix.
7. Docs: extend `docs/deployment-guide.md` L187 paragraph — third segment (engnovate Task 1, incremental via `modified_after` watermark on `crawl_runs`, 10-page backfill cap on first run), sourceName values (`engnovate-scheduled|cli-manual|admin-manual`), 0-records-normal, partial-failure semantics, new CLI flag. Update the L204-207 CLI snippet section.
8. Verify: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api test` + `pnpm --filter @writebuddy/api typecheck`.

## Test Matrix

**Service test infra changes (blocking — do first):**

- `stubYoupassFetch` → route by hostname BEFORE the youpass segment-parsing: `engnovate.com` URLs return a top-level ARRAY keyed by `page` query param (`options.engnovateItems?: EngnovateTopicItem[]`, `blockEngnovate?: boolean` → 403 text/html, capture fetched engnovate URLs). Default `engnovateItems: []` keeps every untouched existing assertion numeric (0 engnovate records = normal). Add an error-response helper (`jsonError(status, body)`) — the existing `jsonResponse` helper only produces 2xx.
- Anti-misroute guard: extend ONE "unchanged" test (L231) with a captured-URL assertion that 0 fetches hit `engnovate.com` under default options — the legacy stub parses EVERY URL through youpass segment logic, so a routing regression would otherwise hide behind 0-record numerics.
- `createFakeMongoClient`: (a) `find(filter = {})` — default the filter to `{}`; the current fake passes `filter` straight into `matchesFilter` → `Object.entries(undefined)` throws, and `readEngnovateWatermark` calls `.find()` with NO argument, so without this default EVERY existing service test crashes, not just new ones. (b) Make the chain work: `find()` returns a builder with `sort()`/`limit()` chainable into `toArray()`/`next()`. (c) `sort({finishedAt: -1})` must ACTUALLY sort the seeded docs (not a no-op) — otherwise the watermark tests pass by insertion order and pin nothing. Keep `matchesFilter` behavior.

**Existing tests — required expectation updates (behavior change is intended, per failure-mode matrix):**

| Test (line) | Old expectation | New expectation |
|---|---|---|
| L251 youpass 403 fails loud | rejects, failed run | REWRITE: also stub `blockEngnovate` → still rejects + failed doc (total failure). Keep Cloudflare message assertion |
| L284 invalid rate >20% | rejects, failed run | Partial success now (engnovate ok/0): either flip to partial-success assertions OR block engnovate to keep the abort case — pick flip (partial) and add the blocked variant as a new test |
| L400 triggeredBy on failed path | failed doc | Stub `blockEngnovate` too → preserves failed-path coverage unchanged |
| L505 image-guard abort >30% | rejects | Same choice as L284: partial success + new both-blocked abort variant |
| L231, L271, L306, L334, L361, L381, L415, L438, L480, L535 | — | Unchanged with default `engnovateItems: []`; L231 additionally gains the anti-misroute captured-URL assertion (0 engnovate.com fetches) |

**New tests:**

| # | Test | Assert |
|---|------|--------|
| 1 | 3-segment success | read=4 (2 youpass + 2 engnovate); stored docs: 2 with `sourceName` = options.source, 2 with derived name; `perTask` has 3 entries with `source` fields; `sources` both ok |
| 2 | sourceName derivation | run with `youpass-scheduled` / `cli-manual` / `admin-manual` → engnovate docs carry `engnovate-scheduled` / `engnovate-cli-manual` / `engnovate-admin-manual` |
| 3 | engnovate 0 records normal | success; read = youpass count only; run doc has `watermarks.engnovate`; no failure markers |
| 4 | engnovate segment failure | youpass docs inserted; `sources.engnovate.status='failed'` + error mentioning `Engnovate` (not `YouPass`); run doc status `success`; `watermarks` ABSENT; runCrawl resolves (no throw) |
| 5 | youpass segment failure isolation | engnovate docs inserted with derived sourceName; `sources.youpass.status='failed'` + the ORIGINAL crawl error (e.g. Cloudflare message), not a TypeError from the import path; resolves; `watermarks.engnovate` present (engnovate segment succeeded) |
| 6 | both segments fail | rejects; failed run doc; nothing imported |
| 7 | watermark read | seed `crawl_runs` doc `{ watermarks: { engnovate: '2026-08-07T03:00:00.000Z' }, finishedAt }` → captured engnovate fetch URL contains `modified_after=2026-08-07T03%3A00%3A00.000Z` |
| 8 | no prior watermark | no `modified_after` param on engnovate fetches; exactly `engnovateMaxPages` page fetches when stub always returns full pages |
| 9 | maxPages plumbing | `runCrawl({ engnovateMaxPages: 2 })` + full-page stub → at most 2 engnovate page fetches |
| 10 | dry-run does not advance watermark | `apply: false` → run doc has NO `watermarks` (even with engnovate ok) |
| 11 | watermark survives a latest-failed run | seed: [failed run w/o watermarks (newer), success run with watermark (older)] → modified_after still applied (20-doc scan, fake sort orders by finishedAt) |
| 12 | cap does NOT advance watermark | full-page stub (endedBy='cap') → run doc `sources.engnovate.capped: true`, `watermarks` ABSENT; next run re-reads from the old watermark |
| 13 | watermark read failure degrades | fake mongo `find` throws → youpass still crawls + imports; engnovate runs capped backfill; run succeeds; warn logged |
| 14 | poisoned watermark skipped | seed run doc with `watermarks.engnovate: 'garbage'` + older doc with valid watermark → valid one is used; warn logged for the garbage one |

Mapper tests: `sources` mapped through incl. `capped`; per-source `error` URI-redacted + truncated like top-level error.

## Success Criteria

- Full API suite + typecheck green; contracts build green
- Failure-mode matrix fully covered by tests (each row has ≥1 test)
- No changes to importer core, scheduler, admin controller, or module registrations (verified by diff)
- `crawl_runs` docs remain append-only; old docs (no `sources`/`watermarks`/`perTask[].source`) still parse under `CrawlRunSummary`
- First real dry-run manual check: `pnpm --filter @writebuddy/api crawl:writing-questions` — engnovate segment fetches ≤10 pages, engnovate drafts appear with derived sourceName in dry-run counts, youpass counts unchanged

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| R1: Behavior change — single-source failure no longer throws | Certain (by design) | Cron/CLI exit code hides partial failure | `sources` on run doc + error log per segment; admin DTO surfaces it; matrix row pinned by tests; documented in deployment guide |
| R2: First apply run creates ~1000 engnovate drafts → admin review queue spike | Certain (one-time) | Admin workload | Open question (see plan.md) — default cap 10 is CLI-overridable; recent-first curation is the intended behavior |
| R3: Engnovate UGC junk >20% invalid rate → engnovate import perpetually fails | Low-Medium | Engnovate never ingests; youpass unaffected | Sources status makes it visible; if observed, add pre-filter in Phase 1 module (follow-up decision) |
| R4: Watermark regression — failed/dry-run run doc read as latest → full backfill instead of incremental | Low | ≤1000 re-reads, dedupe absorbs | 20-doc scan (test 11); overlap −1h; capped crawls do NOT advance (test 12), so a >cap backlog converges over successive runs instead of being skipped |
| R6: Silently lowered `per_page` (server-side filter) makes every page look "short" → watermark advances past unread items | Low (not observed; WP honors 100 today) | Permanent partial ingestion with normal-looking summaries | Weekly `read` counts in the summary are the tripwire (sustained drop = investigate); documented residual, no code guard |
| R7: Transient non-boundary 400 after a full page misread as end-of-pagination | Low | One week's tail items skipped once | Watermark window still re-covers them on the next run only if they were modified again; accepted residual (body-inspecting 400s would need a local retry-wrapper duplicating fetchJsonWithRetry) |
| R5: Service test restructure breaks mutex/config regression tests | Low | False confidence in concurrency guard | Those tests (L334-434) are verified unaffected — do not touch their assertions |
| Rollback | — | — | Revert service + summary + command + contracts + mapper commits. Already-imported engnovate drafts are valid data (contentHash-deduped); no destructive migration exists. Crawl_run docs with new optional fields remain readable by old code |
