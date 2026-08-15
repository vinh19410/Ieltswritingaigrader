---
title: "Phase 1: Engnovate crawler module, entity decoder, type classifier"
phase: 1
status: todo
priority: P1
effort: 4h
dependencies: none
---

# Phase 1: Engnovate crawler module, entity decoder, type classifier

## Overview

Standalone, pure-fetch crawler module for engnovate.com Task 1 topics (WordPress REST API, verified by probe — see `reports/research-engnovate-source.md`). No service/CLI/scheduler changes in this phase; the module is wired into the orchestrator in Phase 2. Also extracts the shared `ImporterRecord` type to its own module and adds the `'letter'` label to contracts so the classifier's output renders correctly.

**Verified source facts this phase depends on** (all from direct probe, 2026-08-14):

- Endpoint `GET https://engnovate.com/wp-json/wp/v2/ugc_iwt1_topic?per_page=100&page=N` returns a top-level JSON **array** (not `{data:{items}}` like YouPass).
- `x-wp-total: 19459`, `x-wp-totalpages: 195` headers exist but `fetchJsonWithRetry` discards headers — pagination must not depend on them.
- **Out-of-range page (page=999) returns HTTP 400 `rest_post_invalid_page_number`** — with and without `modified_after` (re-verified twice 2026-08-14; an earlier draft of this plan wrongly claimed 200-with-data). A 0-item filtered result returns HTTP 200 `[]` (verified with a future `modified_after`). Therefore: the page loop MUST be bounded by `maxPages`; a full page followed by HTTP 400 on the next page (exact-multiple-of-`per_page` boundary) must be treated as a clean stop, not an error; page-1 400 fails loud.
- Rapid sequential probing hit HTTP 429 in one planning session (not reproduced in every session) — politeness delay + retry backoff are mandatory.
- `modified_after=<ISO8601>` filter works; `orderby=modified&order=desc` accepted.
- Item shape: `{ id, date, modified, link, title: { rendered } }`. `title.rendered` holds the FULL prompt (HTML-entity encoded); `content.rendered` is empty; no images, no taxonomy.

## Requirements

- [ ] New module `crawl-engnovate.ts` crawls Task 1 topics and returns `EngnovateCrawlResult` `{ records: ImporterRecord[], endedBy, skippedOversized }`
- [ ] Incremental support via `modifiedAfter` option; page loop bounded by `maxPages` (default 10); 400-after-full-page boundary treated as a clean stop
- [ ] HTML-entity decode of `title.rendered` with raw-string fallback on malformed entities; lone surrogates and control chars rejected; prompts >10k chars skipped + counted
- [ ] Keyword type classifier mapping to existing TYPE_LABEL_MAP vocabulary, plus `letter`
- [ ] `ImporterRecord` extracted to shared `importer-record.ts`; `crawl-youpass.ts` re-exports it (zero behavior change)
- [ ] `fetchJsonWithRetry` error messages parameterized by source label (youpass messages byte-identical)
- [ ] `'letter': 'Letter'` added to `TYPE_LABEL_MAP` in contracts
- [ ] `crawl-engnovate.test.ts` covering pagination, cap, boundary, modified_after URL param, decode, classifier table, oversized skip
- [ ] Existing tests still pass (`pnpm --filter @writebuddy/api test`)

## Architecture

Three new/changed units, all in `apps/api/src/writing-question-crawler/`:

```
importer-record.ts   (new)  shared ImporterRecord interface (moved from crawl-youpass.ts)
crawl-engnovate.ts   (new)  crawlEngnovate(options) -> EngnovateCrawlResult
                            { records, endedBy: 'exhausted'|'cap', skippedOversized }
                            + decodeHtmlEntities (module-local, exported for tests)
                            + classifyTask1Type   (module-local, exported for tests)
                            + deriveTitle         (module-local, exported for tests)
crawl-youpass.ts     (edit) ImporterRecord interface replaced by re-export
fetch-json-with-retry.ts (edit) error messages parameterized by source label
```

Contracts: `packages/contracts/src/writing-question-contracts.ts` — one map entry.

**Why ImporterRecord extraction**: Phase 2's orchestrator imports records from two sibling crawler modules; importing a type from `crawl-youpass.ts` into `crawl-engnovate.ts` couples two sources. The type is moved verbatim; `crawl-youpass.ts` keeps `export type { ImporterRecord } from './importer-record'` so every existing import path (`crawl-writing-questions.service.ts:25`, tests) keeps working untouched.

**Data flow inside `crawlEngnovate`**:

```
options {modifiedAfter?, maxPages?, delayMs?}          (delayMs test-only; prod 500)
  └─ for page = 1..maxPages:
       GET ...?per_page=100&page={page}&orderby=modified&order=desc[&modified_after=...]
         via fetchJsonWithRetry<EngnovateTopicItem[]>(url, `engnovate trang ${page}`, 'Engnovate')
         catch /^HTTP 400/ AND page > 1  -> break (exact-multiple boundary: WP returns
                                             400 rest_post_invalid_page_number past the
                                             last page; a full prior page makes this the
                                             expected end, not an error. Page-1 400
                                             still fails loud = real config error.)
       items === []          -> break, endedBy = 'exhausted'
       collect items
       items.length < 100    -> break, endedBy = 'exhausted' (short page = last page)
       loop ran to maxPages  -> endedBy = 'cap' (data may remain — caller must NOT
                                advance the watermark; see Phase 2)
       else sleep(delayMs)   -> next page  (politeness; 429 observed once)
  └─ map each item: decodeHtmlEntities(title.rendered) -> prompt
       prompt.length > 10_000 -> skip record (oversized UGC junk; count as skipped,
                                  log — never store multi-MB prompts in writing_questions)
       classifyTask1Type(prompt)        -> type
       deriveTitle(prompt)              -> title
       { title, prompt, type, task:'task1', sourceUrl: item.link, tags: [] }
  └─ return { records, endedBy: 'exhausted' | 'cap', skippedOversized: number }
```

Notes:
- `per_page=100` is the WP max. Short-page stop works because WP returns exactly `per_page` items for full pages. Residual risk (accepted, documented): if engnovate ever silently lowers the honored `per_page` below 100, every page looks "short" and the watermark still advances past unread items — weekly `read` counts in the summary are the observable tripwire (a sustained drop is the signal).
- `modifiedAfter` MUST be `encodeURIComponent`-d when appended (ISO strings contain `:`).
- `fetchJsonWithRetry` gains an optional third param `sourceLabel = 'YouPass'` used ONLY in human-readable error messages (`'YouPass trả HTTP 403 ở …'` → `'{sourceLabel} trả HTTP 403 ở …'`). Existing youpass callers pass nothing → byte-identical messages → existing youpass message assertions unchanged. Engnovate passes `'Engnovate'` so `sources.engnovate.error` never blames the wrong source during an incident. Retry/fail-loud semantics untouched; not a rename of the helper.
- The 400-boundary catch lives in the CALLER loop, not the helper: `fetchJsonWithRetry` retries a 400 three times (it only fail-louds 403/non-JSON), so the caller sees the final `/^HTTP 400/` message after the budget. Retry waste on the boundary (~7s once per run max) is accepted — changing the shared helper's 400 semantics would ripple into YouPass behavior. The catch must match the message prefix precisely and only fire for `page > 1`. Residual risk (accepted): a transient non-boundary 400 arriving exactly after a full page is misread as end-of-pagination; the next run's watermark window re-covers it only if the watermark didn't advance past it — same class as the cap risk, mitigated by the endedBy rule below.
- `endedBy` exists so the caller can enforce: watermark advances ONLY on `'exhausted'`. On `'cap'` the watermark must stay put so the next run re-reads the remainder (contentHash dedupe absorbs the overlap; the backlog converges once volume drops below the cap).
- Oversized-prompt skip (>10k chars) is crawler-side because the importer schema has no max length (locked: no importer core change); skipped records are counted in `skippedOversized` + logged, keeping multi-MB UGC payloads out of `writing_questions` and `rawPayload`.
- Empty decoded prompt items are NOT pre-filtered: the importer's invalid-rate guard (20%) is the existing junk protection, same as YouPass. See Risk R3.

## Related Code Files

| File | Action | Reference |
|------|--------|-----------|
| `apps/api/src/writing-question-crawler/importer-record.ts` | create | interface moved verbatim from `crawl-youpass.ts:82-96` |
| `apps/api/src/writing-question-crawler/crawl-engnovate.ts` | create | ~200 lines incl. constants + result type |
| `apps/api/src/writing-question-crawler/crawl-engnovate.test.ts` | create | node:test, stub-fetch pattern |
| `apps/api/src/writing-question-crawler/crawl-youpass.ts` | edit | replace interface block with re-export; nothing else changes |
| `apps/api/src/writing-question-crawler/fetch-json-with-retry.ts` | edit | optional `sourceLabel = 'YouPass'` param in error messages only; retry semantics untouched |
| `packages/contracts/src/writing-question-contracts.ts` | edit | add `'letter': 'Letter'` to `TYPE_LABEL_MAP` (line 26-43) |

ImporterRecord import inventory (all covered by the re-export, no edits needed): `crawl-writing-questions.service.ts:25`, `enrich-with-r2-images.ts:11` (imports `type { ImporterRecord } from './crawl-youpass'`), `crawl-youpass.test.ts`, `crawl-writing-questions.service.test.ts`.

Read first: `crawl-youpass.ts` (structure to mirror), `fetch-json-with-retry.ts` (contract), `crawl-youpass.test.ts` (stub-fetch test pattern incl. `jsonHeaders()` helper).

## Implementation Steps

1. Create `importer-record.ts`:

```ts
// Shared shape every source crawler emits and the importer core consumes.
// task is a plain union so this module has no dependency on any source module.
export type WritingCrawlerTask = 'task1' | 'task2';

export interface ImporterRecord {
  title: string;
  prompt: string;
  type: string;
  topic?: string;
  task: WritingCrawlerTask;
  imageUrl?: string;
  sourceImageUrl?: string;
  sourceUrl: string;
  tags: string[];
}
```

(Copy the field comments from `crawl-youpass.ts:82-96` — they document the `sourceImageUrl` R2-migration invariant and must not be lost.)

2. In `crawl-youpass.ts`: delete the local `ImporterRecord` interface; keep `YoupassTask` where it is; add `export type { ImporterRecord } from './importer-record';`. Youpass code uses the imported type implicitly via the re-export — no other edit. `YoupassTask` and `WritingCrawlerTask` are structurally identical unions, assignment-compatible both ways.

3. Create `crawl-engnovate.ts` with, in order:

   a. Constants: `const API_URL = 'https://engnovate.com/wp-json/wp/v2/ugc_iwt1_topic';`, `const PAGE_SIZE = 100;`, `const DEFAULT_MAX_PAGES = 10;`, plus a mutable `let delayMs = 500;` + `export function setEngnovateDelayMsForTesting(ms: number)` — mirrors `setYoupassRetryDelaysMsForTesting` (`fetch-json-with-retry.ts:22-24`); WITHOUT it, the multi-page tests below sleep real 500ms × ~9 pages each (~10-15s added suite time; the retry-delay test hook does NOT cover this politeness delay).

   b. `export interface EngnovateCrawlOptions { modifiedAfter?: string; maxPages?: number }` — `modifiedAfter` is an ISO8601 timestamp string; `undefined` means "no watermark yet → recent-first backfill, capped". `crawlEngnovate` returns `EngnovateCrawlResult`:

```ts
export interface EngnovateCrawlResult {
  records: ImporterRecord[];
  // 'exhausted' = reached a confident end (empty page, short page, or 400
  // boundary). 'cap' = stopped at maxPages with data possibly remaining —
  // the caller must NOT advance the watermark in that case (Phase 2).
  endedBy: 'exhausted' | 'cap';
  skippedOversized: number; // records dropped for prompt > 10k chars
}
```

   c. `interface EngnovateTopicItem { id: number; date: string; modified: string; link: string; title: { rendered: string } }`

   d. `decodeHtmlEntities(raw: string): string` — no HTML-entity decoder dependency exists in `apps/api/package.json` (verified: zod, mongodb, Nest, AWS SDK, openai, clerk, mammoth, resend, p-limit — none decode entities), so a small local decoder:

```ts
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
};
// WP title.rendered typically carries &#8217; &#8220; &#8221; &#8211; &#8230; &amp;
function decodeHtmlEntities(raw: string): string {
  return raw.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      return safeCodePoint(parseInt(body.slice(2), 16), match);
    }
    if (body.startsWith('#')) {
      return safeCodePoint(parseInt(body.slice(1), 10), match);
    }
    return NAMED_ENTITIES[body] ?? match; // unknown named entity: keep raw
  });
}
function safeCodePoint(code: number, fallback: string): string {
  // Malformed/invalid code points keep the raw text rather than crashing the
  // crawl — a bad entity must not drop a record. Reject lone surrogates
  // (0xD800-0xDFFF — BSON re-encodes them to U+FFFD, silently corrupting the
  // contentHash input vs what admin sees) and C0 control chars (except tab/
  // LF/CR, which whitespace normalization collapses anyway).
  if (!Number.isFinite(code) || code > 0x10ffff) return fallback;
  if (code >= 0xd800 && code <= 0xdfff) return fallback;
  if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return fallback;
  try {
    return String.fromCodePoint(code);
  } catch {
    return fallback;
  }
}
```

   After decoding, normalize whitespace: `.replace(/\s+/g, ' ').trim()` (probe showed titles need it).

   e. `classifyTask1Type(text: string): string` — pure, lowercase-input keyword heuristic. Order: letter → mixed → single match → unknown:

```ts
const TYPE_KEYWORDS: Array<{ type: string; pattern: RegExp }> = [
  { type: 'bar chart',  pattern: /\bbar chart\b/ },
  { type: 'line graph', pattern: /\bline graph\b|\bline chart\b/ },
  { type: 'pie chart',  pattern: /\bpie chart\b/ },
  { type: 'table',      pattern: /\btable\b/ },
  { type: 'map',        pattern: /\bmap\b/ },        // \b: "roadmap" does NOT match
  { type: 'process',    pattern: /\bprocess\b|\bdiagram\b|\bflow\s?chart\b/ },
];

export function classifyTask1Type(decodedPrompt: string): string {
  const text = decodedPrompt.toLowerCase();
  // A letter prompt asks "write a letter" and never describes a chart — check first.
  if (/\b(?:write|writing)\s+(?:a|an)\s+letter\b/.test(text)) return 'letter';
  const matched = new Set(TYPE_KEYWORDS.filter((k) => k.pattern.test(text)).map((k) => k.type));
  if (matched.size >= 2) return 'mixed';
  return matched.values().next().value ?? 'unknown';
}
```

   Rationale for precedence: letter salutation beats everything (locked decision); 2+ distinct chart keywords → `mixed` (matches YouPass vocabulary and engnovate's own "Multiple Graphs" archive filter); `diagram`/`process`/`flow chart` → `process` even when the word "chart" appears ("flow chart" must not count as a chart type for the mixed rule — note the flow-chart alternative lives inside the process pattern only).

   f. `deriveTitle(prompt: string): string` — if `prompt.length <= 120` return prompt; else cut at the last space at index < 120; **if no space exists (`lastIndexOf` < 1) hard-cut at 120** — never return an empty string (an empty title makes the importer reject the record; no-space UGC junk would then trip the 20% invalid-rate guard deterministically):

```ts
function deriveTitle(prompt: string): string {
  if (prompt.length <= 120) return prompt;
  const cut = prompt.lastIndexOf(' ', 120);
  return (cut <= 0 ? prompt.slice(0, 120) : prompt.slice(0, cut)).trim();
}
```

   YouPass has a real separate title; engnovate does not, so the title is a display label derived from the prompt (full text always lives in `prompt`).

   g. Mapping + `crawlEngnovate` loop exactly as in the Architecture diagram. Log lines mirror youpass style: `Fetching page 1...`, `Total fetched: N topics across M pages`.

   h. Sleep helper (copy the 3-line `sleep` from `crawl-youpass.ts:176-178`; not worth a shared util for one caller).

4. Add `'letter': 'Letter'` to `TYPE_LABEL_MAP` in `packages/contracts/src/writing-question-contracts.ts` (Task 1 graph-type block). Purely additive: `getTypeLabel` already falls back to capitalize-first-letter for unknown values, and consumers (`apps/web/src/app/components/question-selection.tsx:230`, `EssaySubmission.tsx:356`) render whatever string arrives — old frontends simply show "Letter" via fallback even before a web redeploy. No contract schema change (`type` stays a free string).

5. Write `crawl-engnovate.test.ts` (node:test, same conventions as `crawl-youpass.test.ts`): URL-routing stub (see Test Matrix). In `afterEach`, reset BOTH test hooks: `setYoupassRetryDelaysMsForTesting([1000, 2000, 4000])` and `setEngnovateDelayMsForTesting(500)` (mirror `crawl-youpass.test.ts:84-90`), and call `setEngnovateDelayMsForTesting(0)` + `setYoupassRetryDelaysMsForTesting([0, 0, 0])` at the top of every multi-page test — the retry hook does NOT cover the politeness delay.

## Test Matrix (crawl-engnovate.test.ts)

| # | Test | Stub setup | Assert |
|---|------|-----------|--------|
| 1 | maps a topic to ImporterRecord | 1 item: `title.rendered = "The pie chart below shows visitor numbers &#8212; 2020.&#8221;"`, link set | prompt decoded (`—` `”` literal), type `'pie chart'`, task `'task1'`, tags `[]`, sourceUrl = link, title = prompt (short), `topic`/`imageUrl`/`sourceImageUrl` undefined; `endedBy: 'exhausted'`, `skippedOversized: 0` |
| 2 | entity decode table (direct fn) | n/a | `&amp;`→`&`, `&#8217;`→`'`, `&#x2019;`→`'`, `&quot;`→`"`, `&nbsp;`→space, `&#xD800;`→raw (lone surrogate rejected), `&#0;`→raw (control rejected), `&bogus;`→raw, `&#9999999999;`→raw, `&#xZZ;`→raw, whitespace collapse `"a \n b"`→`"a b"` |
| 3 | classifier table (direct fn) | n/a | `"pie chart"`→pie chart; `"bar chart and line graph"`→mixed; `"process/diagram"`→process; `"flow chart illustrates"`→process (NOT mixed); `"write a letter to your friend"`→letter; `"the table below"`→table; `"changes on the map"`→map; `"roadmap of the city"`→unknown; `""`→unknown |
| 4 | title derivation (direct fn) | n/a | ≤120 chars unchanged; 300-char → length ≤120, ends on word boundary; **200-char NO-space → hard-cut length 120, non-empty** (empty title = importer invalid = 20%-guard trigger) |
| 5 | pagination: stops on short page | page1=100 items, page2=37 | exactly 2 fetches, 137 records, `endedBy: 'exhausted'` |
| 6 | maxPages cap | every page returns 100 items | exactly `maxPages` fetches (cap is the safety bound against runaway loops), `endedBy: 'cap'` |
| 7 | empty first page | page1=[] | 0 fetch loops beyond page 1, returns `records: []`, `endedBy: 'exhausted'` |
| 8 | modifiedAfter in URL | capture fetched URLs | URL contains `modified_after=2026-08-07T03%3A00%3A00.000Z` (encoded) + `orderby=modified&order=desc`; absent when option undefined |
| 9 | default maxPages = 10 | every page full | 10 fetches when maxPages not passed |
| 10 | 403 fails loud | 403 + text/html | throws `YoupassSourceBlockedError`, message mentions `Engnovate` (not `YouPass`) |
| 11 | 400 boundary = clean stop | page1=100 items, page2=HTTP 400 | returns 100 records, `endedBy: 'exhausted'`, no throw (exact-multiple-of-per_page end) |
| 12 | 400 on page 1 fails loud | page1=HTTP 400 | throws (real config error, not a boundary) |
| 13 | oversized prompt skipped | 1 normal item + 1 item with 20k-char prompt | 1 record, `skippedOversized: 1` |
| 14 | youpass messages unchanged | call helper with no sourceLabel (direct) | 403 message still says `YouPass` (backward-compat for existing assertions) |

## Success Criteria

- `node --import tsx --test src/writing-question-crawler/crawl-engnovate.test.ts` green (run from `apps/api`)
- Full suite `pnpm --filter @writebuddy/api test` green (re-export keeps all existing imports compiling)
- `pnpm --filter @writebuddy/api typecheck` green
- No file in this phase exceeds ~200 lines without a documented reason (modularization rule); decoder/classifier live inside `crawl-engnovate.ts` as exported pure functions — split further only if the file grows past the limit

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| R1: Site rate-limits (429) during page loop | Medium (observed once under rapid probing; weekly cadence with 500ms delay should stay well under it) | Segment fails → Phase 2 fault isolation contains it | 500ms inter-page delay; `fetchJsonWithRetry` already retries 429 with backoff |
| R2: Exact-multiple-of-100 result set → next page returns HTTP 400 → naive loop errors (after wasteful retries) | Verified real (page=999 → 400 `rest_post_invalid_page_number`) | Segment fails on a healthy source | Caller-side catch: `/^HTTP 400/` on `page > 1` = clean stop (test 11); page-1 400 still fails loud (test 12); maxPages hard bound remains (test 6) |
| R3: User-generated junk (empty/short titles) inflates invalid rate >20% → engnovate import aborts | Low-Medium | engnovate segment failed, youpass unaffected (Phase 2) | Accept: guard is the intended protection; observe first real run before adding pre-filters (YAGNI) |
| R4: Classifier mislabels (e.g. prompt mentions "table" in prose) | Medium | Wrong `type` label on a draft | Never blocks import; type is editable before publish; heuristic documented; unknown fallback exists |
| Rollback | — | — | Delete the 3 new files (`importer-record.ts`, `crawl-engnovate.ts`, `crawl-engnovate.test.ts`), revert the 3 edits (youpass re-export, `fetchJsonWithRetry` source-label param, contracts `letter` entry — each is a few lines and message-byte-compatible for existing callers). No schema/data migration in this phase |
