# Scout: admin question detail + edit cached learning content

Date: 2026-08-17
Scope: API + contracts for admin question detail and editing cached `writingGuide` / `collocationSuggestions` / sample essay.
Work context: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader`

## Headline

Admin question API has list/create/update/status/image/crawl. **No GET `:id`. No cache fields on admin contracts. No admin write path for the three learning caches.** Public lazy-generate endpoints exist but are `published`-only and will spend tokens on miss. Editing prompt/type/image does **not** invalidate guide or collocation caches.

---

## Relevant Files

### Admin API
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.controller.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin.controller.ts` (users/feedback; not questions)
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin.module.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/auth/admin.guard.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/auth/auth.guard.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/auth/admin-user-ids.ts`

### Public question + cache services
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-questions.controller.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-questions.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-guide.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-guide-model-output.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/collocation.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay-framework.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay-types.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay-model-output.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/learning-content-prewarm.service.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/ielts-writing-framework/sample-source-identity.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` (`IELTS_WRITING_FRAMEWORK_VERSION`)
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-question-importer/create-writing-question-content-hash.ts`

### Contracts
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/admin-writing-questions-contracts.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/admin-crawl-contracts.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/writing-question-contracts.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/collocation-contracts.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/sample-essay-contracts.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/index.ts`

### Web (consumer only; no cache edit)
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts` (`fetchAdminQuestions` / `updateAdminQuestion`; no get-by-id)
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-form-fields.tsx`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin/questions.tsx`

---

## Current admin endpoints (method + path + what they return)

All `admin/*` routes: `@UseGuards(AuthGuard, AdminGuard)`.
- Auth: Bearer Clerk JWT (`userId` = `payload.sub`).
- Admin: `userId` must be in `ADMIN_USER_IDS` CSV. Missing/empty env → empty set → fail-closed 403 `"Admin access required"`.

### `AdminWritingQuestionsController` (`admin/questions`)

| Method | Path | Body/query | Returns |
|---|---|---|---|
| GET | `/admin/questions` | query: `page` (default 1), `limit` (1–50, default 20), optional `task` `type` `status` `search` | `{ items: AdminWritingQuestionListItem[], total }`. Default filter `status ≠ archived`. Each item = question fields + `submissionCount`. **No cache fields.** |
| POST | `/admin/questions` | create schema | `AdminWritingQuestionResponse`. Always `status: draft`. Server computes `contentHash`. |
| PATCH | `/admin/questions/:id` | partial update | `AdminWritingQuestionResponse`. Recomputes `contentHash` if hash-input fields change. **Does not read/write/unset caches.** |
| PATCH | `/admin/questions/:id/status` | `{ status }` | same response |
| PATCH | `/admin/questions/bulk-status` | `{ ids[1–200], status }` | `{ matchedCount }` (local type, not in contracts) |
| DELETE | `/admin/questions/:id` | — | archive → `status: archived`. Same response. Hash untouched. |
| POST | `/admin/questions/upload-image` | multipart `file` + optional `existingImageUrl` `questionId` | `{ imageUrl }`. R2 only, **no Mongo write**. Max 10MB. png/jpeg/webp. |
| POST | `/admin/questions/:id/remove-watermark` | — | same question response. Does **not** recompute `contentHash`. |
| POST | `/admin/questions/crawl` | — | 202 `{ started: true, running: true }` or 409 `{ started: false, running: true }` |
| GET | `/admin/questions/crawl-status` | — | `{ running, lastRun }` |

**Missing:** `GET /admin/questions/:id`. Detail UI today reuses list item from `GET /admin/questions`. Drafts/archived cannot be loaded via public `GET /writing-questions/:id` (published-only).

### `AdminWritingQuestionResponse` fields (verified `admin-writing-questions-contracts.ts:30-45`)

`id task type title prompt imageUrl? sourceUrl? tags status difficulty? sampleAnswer? sourceName? createdAt updatedAt`

Explicitly **must not** expose `rawPayload` or `contentHash`. Also does not expose `sourceImageUrl`, `writingGuide`, `collocationSuggestions`, `sampleEssay`, `sampleEssayFrameworks`.

`sampleAnswer` is crawler/import **string**, not generated sample essay.

Update schema may set/clear: `task type title prompt imageUrl sourceImageUrl(null only) sourceUrl tags difficulty sampleAnswer`. Refine: at least one key.

### Public cache endpoints (not admin; no guards; published-only)

| Method | Path | Behavior |
|---|---|---|
| GET | `/writing-questions` | published list, no caches |
| GET | `/writing-questions/:id` | published metadata only |
| GET | `/writing-questions/:id/writing-guide` | `WritingGuideResponse` or 404/503. **Generates+persists on miss.** |
| GET | `/writing-questions/:id/collocations` | `CollocationSuggestionsResponse`. Generate on miss; serve-stale if regen fails. |
| GET | `/writing-questions/:id/sample-essay` | `SampleEssayResponse`. Lazy generate current framework version; Task1/Task2 fallbacks. |

Do **not** reuse these for admin detail: draft 404; miss spends OpenAI tokens; no write; no freshness metadata for admin.

`WritingQuestionsModule` exports guide/sample/prewarm services but **not** `CollocationService`. `AdminModule` does not import `WritingQuestionsModule`.

---

## Cache field inventory with types

Inline on `writing_questions` Mongo docs. Not in importer `WritingQuestionDocument` or admin TS doc type — both omit caches. Persist only via generate/prewarm `$set`.

### 1. `writingGuide`

| Field | Type | Where |
|---|---|---|
| `sections` | `GuideSection[]` (discriminated `kind`) | Mongo + public response |
| `generatedAt` | `Date` → ISO string in API | both |
| `version?` | `string` | Mongo; public optional |

Public: `{ questionId, sections, generatedAt, version? }`.
Current stamp: `GUIDE_SCHEMA_VERSION = '2026-08-16-v1'` (`writing-question-contracts.ts:62`).

`GuideSection` kinds:
- Task 2: `intro` (`paraphraseHint`, `thesisHint`), `body` (`title`, `topicSentence`, `ideas[1-2]` of `{idea,explain,example,effect}`, optional `connector` `and|or`, `collocations` default `[]` legacy), `conclusion` (`summary`, `restate`), `paraphrasing` (`chains: string[][]` min 1 chain, each ≥2 steps)
- Task 1: `t1-introduction` (`paraphraseHint`), `t1-overview` (`visualType`: `no-change|changes-over-time|map|process`, `overviewHint`), `t1-body` (`title`, `dataGrouping`, `comparisonFocus`) ×2
- Fallback: `generic` (`title`, `content`, optional `items`)

Persist on generate: `{ sections, generatedAt, version: GUIDE_SCHEMA_VERSION }` only if `status === published`.

### 2. `collocationSuggestions`

| Field | Type | Where |
|---|---|---|
| `groups` | `{ category: string, items: { phrase, meaning }[] }[]` | Mongo + public |
| `generatedAt` | `Date` → ISO | both |
| `version?` | `string` | Mongo only (not in public schema) |

Public: `{ questionId, groups, generatedAt }`.
Current stamp: `COLLOCATION_PROMPT_VERSION = '2026-08-15-v1'` (`collocation.service.ts:20`).
Parse: non-empty groups; each group non-empty category + items; each item non-empty phrase+meaning.

### 3. Sample essay (two layers)

**Legacy** `sampleEssay`:
```
{ sections: SampleEssaySection[], generatedAt: Date }
```
`SampleEssaySection = { id: string, content: string }`.

**Current** `sampleEssayFrameworks: Record<version, SampleEssayFrameworkEntry>`:
```
{
  sourceHash: string;          // sha256 of sample source identity
  sections: SampleEssaySection[];
  generatedAt: Date;
}
```
Version key: `IELTS_WRITING_FRAMEWORK_VERSION = '2026-08-16-v1'`.

Public `SampleEssayResponse`: `{ questionId, sections, generatedAt }` — **no** `version`, **no** `sourceHash`, **no** map of all versions.

Required section ids (`sample-essay-model-output.ts:8-12`):
- task1: `introduction`, `overview`, `body1`, `body2`
- task2: `introduction`, `body1`, `body2`, `conclusion`

Generate-time also runs `validateWritingStructure` (word/sentence floors). Serve-path `SampleEssayService.currentEntry` only **normalizes** ids/content (hash + shape); short but structurally valid essay still hits.

### 4. Related but not learning cache

- `contentHash`: sha256 of `{ task, title, type, prompt, sourceUrl, imageUrl: sourceImageUrl ?? imageUrl }` (normalized whitespace). Dedupe unique index. Admin-only internal.
- `sampleAnswer?: string`: imported/crawler model answer. Already admin-editable. Different from generated sample essay.

---

## Validity / stale-hash rules

### Writing guide

Fresh iff **all**:
1. `writingGuide` present
2. `writingGuide.version === GUIDE_SCHEMA_VERSION`
3. `isCachedWritingGuideCurrent(task, sections)` — re-parse via `parseGeneratedWritingGuide` (JSON stringify of `{ sections }`)

Structural lock:
- Task 2: exactly 1 intro + 2 body + 1 conclusion + ≥1 paraphrasing; any other kind fails
- Task 1: exactly 4 sections in order `t1-introduction`, `t1-overview`, `t1-body` title≈`body 1`, `t1-body` title≈`body 2`
- `task` must be `'task1'|'task2'` else never fresh

**No prompt/type/image hash.** Admin PATCH of prompt/title/type/image leaves a current-version guide served as fresh. Version bump or parse fail → lazy regen (no big-bang invalidate). Hit returns original Mongo bytes (parser strips body collocations only on generate, not on serve).

Failed generate is never cached.

### Collocations

Fresh iff:
1. `collocationSuggestions.version === COLLOCATION_PROMPT_VERSION`
2. `toCurrentCollocationGroups(groups)` succeeds

**No content hash.** Prompt/type change does not invalidate.

Serve-stale: if regen throws and old groups still parse, public GET returns old groups (even if version stale). Prewarm treats that as failure (`stale cache still served`).

Collocation prompt for Task 1 may read `writingGuide` `t1-overview.visualType`; that is generate-time only, not a freshness key.

### Sample essay

`createSampleSourceHash` (`sample-source-identity.ts:32-42`) sha256 of:
```
{
  task,
  type: normalizeWritingQuestionType(type),
  prompt: trim + collapse whitespace,
  imageUrl: trim + collapse whitespace,
  writingGuideDigest: sha256(JSON.stringify(writingGuide)) | 'absent',
  collocationDigest: sha256(JSON.stringify(collocationSuggestions)) | 'absent',
}
```

**Not in hash:** `title`, `sourceUrl`, `updatedAt`, `sampleAnswer`.

`absent` ≠ present: missing guide/collocations cannot match an essay hashed against them.

Fresh current entry iff:
1. `sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION]` exists
2. `entry.sourceHash === createSampleSourceHash(question)` (hashes **entire** `writingGuide` / `collocationSuggestions` objects including `generatedAt`/`version`)
3. sections still parse/normalize for the task

Serve (`SampleEssayService`): normalize-only after hash. Framework generate (`currentEntry`): `parseGeneratedSampleEssay` (structure validator). Slight gate split.

Persist uses optimistic filter `{ _id, status: published, task, type, prompt, imageUrl }`. Mismatch → `"Question source changed during generation"`. Does **not** filter on guide/collocation bytes.

Task 1 generate fail: first other-version / legacy essay whose overview has no specific figures. Task 2 generate fail: legacy `sampleEssay` if it still normalizes.

### Admin PATCH vs caches (current behavior)

| Admin change | `contentHash` | `writingGuide` | `collocationSuggestions` | `sampleEssayFrameworks[current]` |
|---|---|---|---|---|
| prompt / type / task / imageUrl | recompute | **stale but still served** | **stale but still served** | hash miss → lazy regen on next **published** public read |
| title / sourceUrl | recompute | unchanged | unchanged | still fresh (not in source hash) |
| tags / difficulty / sampleAnswer / status | no | unchanged | unchanged | unchanged |
| dewatermark reuse R2 key | no | unchanged | unchanged | unchanged (imageUrl value stable) |

Caches are **not** `$unset` on question edit. Draft edits never trigger public regen.

---

## Test files that must be extended

### Contracts (new admin detail / cache write schemas)
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/test/admin-writing-questions-type-contracts.test.ts` — response must keep `contentHash`/`rawPayload` off; add cache payload + reject empty update still
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/test/writing-question-contracts.test.ts` — `writingGuideResponseSchema` / `GUIDE_SCHEMA_VERSION`
- New contract tests for collocation + sample-essay if admin reuses/extends those schemas (none exist today besides writing-guide)

### Admin API
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.controller.guard-wiring.test.ts` — `HANDLER_NAMES` currently `list create bulkSetStatus update setStatus archive removeWatermark` (already incomplete vs crawl/upload). Any new GET/PATCH handlers must be listed (no per-handler guard override).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.service.test.ts` — add `getById`; PATCH cache fields; prove existing update still does not silently drop caches unless designed to; hash collision unchanged
- New controller/service tests for cache PATCH validation + persist + sourceHash recompute
- Fake collection in service test must grow beyond current `AdminWritingQuestionDocument` (no cache keys today)

### Cache validity (must stay consistent if admin writes caches)
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-guide.service.test.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-guide-model-output.test.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/collocation.service.test.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay.service.test.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/sample-essay-framework.service.test.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/ielts-writing-framework/sample-source-identity.test.ts`
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/learning-content-prewarm.service.test.ts` — inventory must count admin-edited current caches as `cached`

No `WritingQuestionsController` test file. If admin GET must not generate, do not hang that invariant only on public controller.

---

## Implementation implications (scout, not a plan)

To support admin detail + edit caches, likely need:

1. `GET /admin/questions/:id` returning metadata + raw caches + freshness flags (`version` match, parse ok, sample `sourceHash` match). Must work for draft/published/archived. **Must not** call OpenAI.
2. New contracts: admin cache DTOs (Mongo `Date` → ISO; include `version`/`sourceHash` that public omits).
3. PATCH(es) that validate with the same parsers as generate (`parseGeneratedWritingGuide`, `parseCollocationGroups`, `normalizeSampleEssaySections` ± structure validator), then `$set` with current version stamps.
4. After manual guide/collocation write: recompute sample `sourceHash` **or** leave essay stale so next public read regenerates. Decide explicitly.
5. After prompt/type/image PATCH: decide whether to `$unset` guide/collocations (today they lie).
6. Manual sample write must set `sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION].sourceHash = createSampleSourceHash(doc)` after the new guide/collocation bytes, else public treat it as miss and overwrite with AI.

---

## Unresolved Questions

1. Admin GET detail: return raw Mongo caches + flags, or only “fresh” shapes? Show stale caches for editing?
2. One `PATCH /admin/questions/:id/learning-content` vs three endpoints?
3. Manual edit: keep current `version` stamps so public serves immediately, or bump/custom stamp so public regenerates?
4. On prompt/type/image PATCH: unset all three caches, unset only sample (hash already covers it), or leave as today?
5. Manual sample essay: require generate-time structure floors (word/sentence) or serve-path normalize-only?
6. Editing guide/collocations: auto-invalidate / rewrite sample `sourceHash` / require admin to save essay too?
7. Allow cache write on `draft`/`archived`? Public generate still published-only — draft edits stay invisible until publish.
8. Expose `sourceHash`/`version` to admin UI? Public contracts hide them.
9. Reuse public `GET /writing-questions/:id/{writing-guide,collocations,sample-essay}` for published-only preview? Token risk on miss.
10. `sampleAnswer` string stays a separate admin field?

---

Status: DONE
Summary: Admin question API has no GET-by-id and no cache read/write. Three learning caches live on `writing_questions` with version (guide/collocations) or `sourceHash` (sample essay). Prompt edits do not invalidate guide/collocations.
Concerns/Blockers: Feature needs contract + endpoint design before implement. Public generate-on-GET is unsafe for admin preview.
