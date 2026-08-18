---
title: "Phase 1: Start"
status: todo
phase: 1
priority: P1
effort: 0.75d
dependencies: []
---

# Phase 1: API 0-AI — contracts, GET :id, 3 GET + 3 PATCH

## Overview

Ship admin read/write for question metadata-by-id + 3 cached learning surfaces. **Zero OpenAI.** File-ownership: contracts + admin API + new `admin-question-learning-content.service.ts`. Do **not** touch `apps/web`. Do **not** import/re-provide `CollocationService`.

Context: [scout-admin-api](./reports/scout-admin-api.md), [researcher-02](./reports/researcher-02-learning-content-edit.md). Locked: GET shape B, 404 only absent/unparseable, archived allowed, no nest into `PATCH :id`.

## Requirements

**Functional**

- `GET /admin/questions/:id` → existing `AdminWritingQuestionResponse` (metadata only). Any status incl. `archived`. Invalid id → 404 via `requireObjectId`. **Missing doc:** `if (!doc) throw new NotFoundException(NOT_FOUND_MESSAGE)` **trước** `toResponse` (`toResponse` deref `doc._id` không guard — `admin-writing-questions.service.ts:510`). **No** `writingGuide` / `collocationSuggestions` / `sampleEssay*` / `contentHash` / `rawPayload` / `sourceHash`.
- 3 GET cached-read (0 AI), same `AuthGuard+AdminGuard` as controller (`admin-writing-questions.controller.ts:52-53`):
  - `GET /admin/questions/:id/writing-guide`
  - `GET /admin/questions/:id/collocations`
  - `GET /admin/questions/:id/sample-essay`
- 3 PATCH verb-routes (0 AI):
  - `PATCH /admin/questions/:id/writing-guide`
  - `PATCH /admin/questions/:id/collocations`
  - `PATCH /admin/questions/:id/sample-essay`
- GET stale-but-parseable → **200 + `validity`**. 404 only: question absent **or** cache absent **or** unparseable.
- PATCH absent cache → 404 (empty = generate later; this plan không tạo cache từ không). Legacy essay (chỉ `sampleEssay`) → GET 200 `validity:'legacy'`; PATCH essay → 404 (không ghi legacy).
- PATCH guide/collo: **không** `$unset` / restamp essay `sourceHash`. Trả `cascade`.
- PATCH essay (framework entry tồn tại): restamp `sourceHash = createSampleSourceHash(doc)` (`sample-source-identity.ts:32-42`).
- **Re-anchor** (hash stale, sections **không** đổi): `$set` chỉ `sourceHash` + `updatedAt`. **Skip** `validateWritingStructure` / word floor. Giữ `generatedAt` + `sections`.
- No-op (canonical content equal + stamps already current): **không** `$set generatedAt`. Digest gồm `generatedAt` vì hash **cả object** (`sample-source-identity.ts:27-29`) — **không** viện test `:32-53` (test đó đổi sections/groups, không isolate generatedAt).
- Client **không** gửi `generatedAt` / `version` / `sourceHash` / `questionId` (`.strict()`).
- Archived: GET/PATCH giống draft. Public endpoints không đổi (vẫn published-only 404 — `writing-questions.service.ts:70-76`, guide/collo/essay filter `status: 'published'`).

**Non-functional**

- Declare `GET(':id')` **after** `GET('crawl-status')` (`controller.ts:110-114`). Nest matches method+path (`:77-82`) nhưng convention + test crawl-status vẫn 200.
- New service nếu `admin-writing-questions.service.ts` (568 dòng) phình — **lock: tạo** `admin-question-learning-content.service.ts`.
- Export `parseCollocationGroups` (hiện private `:331`). **Cấm** `AdminModule` re-provide `CollocationService`. **Cấm** `AdminModule.imports` `WritingQuestionsModule` trong phase này (260815 Phase 2 mới cần cho POST generate).
- Global throttle 60/min đủ (không burn token). Không `@Throttle` hẹp (đó là POST generate 260815).
- Bump `updatedAt` chỉ khi thật sự `$set` cache. Không đụng `contentHash` / `rawPayload`.

## Architecture

```
AdminWritingQuestionsController (thin)
  GET :id            → AdminWritingQuestionsService.getById → toResponse
  GET/PATCH surfaces → AdminQuestionLearningContentService
                         findOne(_id) any status
                         parse* (no getOrGenerate*)
                         $set cache subdoc + updatedAt
```

**GET :id data flow:** `id` → `requireObjectId` → `findOne({_id})` → **null → 404** → `toResponse` (`service.ts:510-526`). Same fields as list item minus `submissionCount`.

**Cấm reuse `SampleEssayService.currentEntry` / `SampleEssayFrameworkService.currentEntry`.** Cả hai: hash lệch → `undefined` (= 404-on-stale, phá locked #7). Helper riêng `toAdminEssaySurface(doc)`:

- normalize OK + hash match → 200 `validity:'current'` `source:'framework'`
- normalize OK + hash lệch → 200 `validity:'stale'` `source:'framework'`
- framework normalize fail + legacy normalize OK → 200 `validity:'legacy'` `source:'legacy'`
- else 404

Mapper `toEssaySurfaceResponse`: `{ questionId, sections, generatedAt, validity, source }` — **cấm** spread Mongo entry (`sourceHash` trên `sample-essay-types.ts:4-8`). Test `'sourceHash' in body === false`.

**GET surface validity**

| Surface | 404 | `current` | `stale` | `legacy` |
|---------|-----|-----------|---------|----------|
| Guide | no doc / no `writingGuide` / `parseGeneratedWritingGuide` fail (`writing-guide-model-output.ts:23-68`) | parse OK **and** `version === GUIDE_SCHEMA_VERSION` (`writing-question-contracts.ts:62`) | parse OK, version mismatch | — |
| Collo | no doc / no `collocationSuggestions` / `parseCollocationGroups` throw (`collocation.service.ts:331-365`) | parse OK **and** `version === COLLOCATION_PROMPT_VERSION` (`:20`) | parse OK, version mismatch | — |
| Essay | no doc / no parseable framework **and** no parseable legacy | `sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION]` normalize OK **and** `sourceHash === createSampleSourceHash(doc)` (`sample-essay.service.ts:78-91` predicate, **không** gọi generate) | framework normalize OK, hash mismatch | no current-version parseable framework; `sampleEssay` normalize OK |

Essay hash input = `{ task, type, prompt, imageUrl, writingGuide, collocationSuggestions }` — **không** `title`/`sourceUrl`/`updatedAt` (`sample-source-identity.ts:32-42`).

Prefer framework over legacy khi cả hai parse được. Response **cấm** `sourceHash`.

**PATCH write rules**

1. `requireObjectId` → 404 question.
2. Cache absent (guide/collo missing; essay missing **framework** entry) → 404.
3. Validate:
   - Guide: `const parsed = parseGeneratedWritingGuide(...)`. **`if (!parsed.ok) throw BadRequestException({ message: 'Invalid body', issues: parsed.issues })`**. Parser **không throw** — return `{ok,issues}` (`writing-guide-model-output.ts:23-68`). Cấm "map throw".
   - Collo: `parseCollocationGroups(groups)` (export) — **có throw**. Fail → 400.
   - Essay **content đổi**: `normalizeSampleEssaySections` + `validateWritingStructure({ generationMode: false })` (floor **150/250** + sentence/figure lint `:97-119`). Fail → 400. **Không** `MIN_VERBATIM_COLLOCATIONS`.
   - Essay **re-anchor only** (normalized sections === stored): **skip** structure validator.
4. No-op skip `$set` khi:
   - Guide/collo: re-parse **stored** qua cùng parser (strip `body.collocations` cả hai phía — `:97-99`), so `JSON.stringify(parsedIncoming.sections) === JSON.stringify(parsedStored.sections)` **và** version đã = stamp. **Không** so Mongo raw vs parsed (legacy chips / key order → false dirty → restamp `generatedAt` → essay hash lật).
   - Essay: normalized sections equal stored **và** `sourceHash` đã khớp.
   - Return GET-shaped body; `generatedAt` **giữ nguyên**. Fixture test: body.collocations legacy + Save không đổi hint → `generatedAt` giữ, `cascade.sampleEssayStale=false`.
5. Content đổi:
   - Guide: `$set writingGuide: { sections: parsed, generatedAt: now, version: GUIDE_SCHEMA_VERSION }`, `updatedAt`.
   - Collo: `$set collocationSuggestions: { groups: parsed, generatedAt: now, version: COLLOCATION_PROMPT_VERSION }`, `updatedAt`.
   - Essay: `$set sampleEssayFrameworks.${IELTS_WRITING_FRAMEWORK_VERSION}: { sourceHash: createSampleSourceHash(docAfterRead), sections, generatedAt: now }`, `updatedAt`. **Không** ghi `sampleEssay` legacy.
6. Essay content **không** đổi nhưng hash stale (QC re-anchor): `$set` chỉ `sourceHash` (+ `updatedAt`). **Giữ** `generatedAt` + `sections`. **Skip** floor 150/250.
7. Guide/collo sau write: **không** đụng essay. `cascade = { sampleEssayStale, publicWillLazyRegenerate }`:
   - `sampleEssayStale` = có framework/legacy parseable **và** `createSampleSourceHash(docWithNewGuide)` ≠ stored framework hash (hoặc chỉ có legacy).
   - `publicWillLazyRegenerate` = `sampleEssayStale && status === 'published'` (public GET sample sẽ lazy-gen — `writing-questions.controller.ts:86-99`, no auth).
8. `matchedCount`/findOneAndUpdate null → 404.
9. Check `matchedCount === 1` analog: `findOneAndUpdate` return null → 404.

**CAS public generate persist (accepted red-team F1):** `sample-essay-framework.service.ts` `updateOne` hiện filter `_id + status + task + type + prompt + imageUrl` (`:224-245`) — **không** lock `sourceHash`. Admin PATCH essay giữa `generateOnDemand` → AI đè QC.

- Capture `sourceHashAtStart` (hoặc absent) trước AI.
- Persist filter thêm: field absent **hoặc** `sampleEssayFrameworks.{ver}.sourceHash === sourceHashAtStart`.
- `matchedCount=0` → throw, **không** `$set`. Không disable lazy-gen. Không `humanEdited` flag (rejected — lock warn, không skip-lazy-gen).

**Metadata `update()` cascade (accepted F3):** nếu `PATCH :id` đổi `task|type|prompt|imageUrl` — tính cùng `cascade` (so hash essay sau `$set` vs stored). Trả kèm response **hoặc** FE GET surface sau invalidate. Phase 2 toast published. **Không** nest surface body vào `PATCH :id`.

**Không** gọi `getOrGenerateGuide` / `getOrGenerateSuggestions` / `getOrGenerateSampleEssay`.

## Related Code Files

**Create**

- `packages/contracts/src/admin-question-learning-content-contracts.ts` — patch + admin surface response (+ optional `cascade`)
- `packages/contracts/test/admin-question-learning-content-contracts.test.ts`
- `apps/api/src/admin/admin-question-learning-content.service.ts`
- `apps/api/src/admin/admin-question-learning-content.service.test.ts`

**Modify**

- `packages/contracts/src/index.ts:23` — `export *` file mới (sau `admin-writing-questions-contracts`)
- `apps/api/src/admin/admin-writing-questions.controller.ts` — `GET(':id')` sau `crawl-status`; 3 GET + 3 PATCH thin handlers
- `apps/api/src/admin/admin-writing-questions.service.ts` — `getById` (null-check + `toResponse`). `update()`: nếu đổi `task|type|prompt|imageUrl` attach/compute `cascade` (không `$unset` cache). **Không** nhét GET/PATCH surface vào đây
- `apps/api/src/writing-questions/sample-essay-framework.service.ts` — persist `updateOne` CAS `sourceHashAtStart` (F1)
- `apps/api/src/writing-questions/sample-essay-framework.service.test.ts` — gen in-flight + admin hash change → no overwrite
- `apps/api/src/admin/admin.module.ts:22-24` — provider `AdminQuestionLearningContentService`. **Không** import `WritingQuestionsModule`
- `apps/api/src/admin/admin-writing-questions.controller.guard-wiring.test.ts:9-17` — thêm 7 handler names
- `apps/api/src/admin/admin-writing-questions.service.test.ts` — `getById` draft/published/archived/404; response vẫn không có cache/hash fields
- `apps/api/src/writing-questions/collocation.service.ts:323-365` — `export function parseCollocationGroups` + `export function toCurrentCollocationGroups`. Giữ `COLLOCATION_PROMPT_VERSION` tại `:20`. Admin service import symbol, **không** inject class

**Delete:** none

**Do not modify:** `writing-questions.controller.ts` public GET; `AdminWritingQuestionDocument` cache fields không bắt buộc trên GET `:id` (new service dùng doc type riêng, clone shape `sample-essay-types.ts:10-36`); `admin-writing-questions-contracts.ts` update schema (cấm nest).

## Implementation Steps

1. **Contracts** — new file:

```ts
adminWritingGuidePatchSchema = z.object({ sections: z.array(guideSectionSchema).min(1) }).strict()
adminCollocationsPatchSchema = z.object({ groups: z.array(collocationGroupSchema).min(1) }).strict()
adminSampleEssayPatchSchema = z.object({ sections: z.array(sampleEssaySectionSchema).min(1) }).strict()
adminSurfaceCascadeSchema = z.object({
  sampleEssayStale: z.boolean(),
  publicWillLazyRegenerate: z.boolean(),
})
adminWritingGuideSurfaceResponseSchema = writingGuideResponseSchema.extend({
  validity: z.enum(['current', 'stale']),
  cascade: adminSurfaceCascadeSchema.optional(),
})
adminCollocationsSurfaceResponseSchema = collocationSuggestionsResponseSchema.extend({
  validity: z.enum(['current', 'stale']),
  cascade: adminSurfaceCascadeSchema.optional(),
})
adminSampleEssaySurfaceResponseSchema = sampleEssayResponseSchema.extend({
  validity: z.enum(['current', 'stale', 'legacy']),
  source: z.enum(['framework', 'legacy']),
})
```

   Reuse `guideSectionSchema` (`writing-question-contracts.ts:196-205` — **8 kinds**), `collocationGroupSchema` (`collocation-contracts.ts:9-12`), `sampleEssaySectionSchema` (`sample-essay-contracts.ts:3-6`). Export types. `index.ts` re-export.

2. **Contract tests** — reject patch with `generatedAt`/`version`/`sourceHash`/`questionId`; reject empty sections/groups; accept 8 guide kinds; response parse; `adminWritingQuestionResponseSchema` **vẫn** không có surface keys (regression trong test metadata cũ `packages/contracts/test/admin-writing-questions-type-contracts.test.ts` — thêm assert `'writingGuide' in shape === false`).

3. **Export parsers** — `collocation.service.ts`: đổi `function parseCollocationGroups` / `toCurrentCollocationGroups` → `export function`. Existing `collocation.service.test.ts` phải green (vẫn import service).

4. **`AdminWritingQuestionsService.getById`** — `requireObjectId` + `findOne({ _id })` + **`if (!doc) throw NotFoundException`** + `toResponse`. Không filter `status`. Tests: 3 status 200; bad ObjectId 404; missing 404; keys exclude `contentHash`/`rawPayload`/`writingGuide`/`sourceHash`.

5. **`AdminQuestionLearningContentService`** — inject `MONGO_DB` only. Methods: `getWritingGuide` `getCollocations` `getSampleEssay` `updateWritingGuide` `updateCollocations` `updateSampleEssay`. Dates → ISO. Guide: `if (!parsed.ok) throw BadRequestException({ issues: parsed.issues })`. Essay GET: `toAdminEssaySurface` — **không** gọi `currentEntry`. Response via omit-hash mapper.

6. **Controller** — inject new service. Handler names (guard test): `getById`, `getWritingGuide`, `getCollocations`, `getSampleEssay`, `updateWritingGuide`, `updateCollocations`, `updateSampleEssay`. Pattern body parse = `update` (`controller.ts:165-178`). `GET(':id')` **ngay sau** `crawlStatus` (`:110`). PATCH surfaces cạnh `setStatus` (`:181`).

7. **Module** — `providers: [..., AdminQuestionLearningContentService]`. Comment: cấm re-provide writing-question AI services.

8. **Service tests** (fake collection, copy pattern `admin-writing-questions.service.test.ts:22-76`):
   - GET guide current / stale-version parseable / unparseable / absent / archived
   - GET collo tương tự
   - GET essay current / stale-hash parseable / legacy-only / unparseable / absent
   - PATCH guide content change: `generatedAt` mới, essay `sourceHash` **không** đổi, `cascade.sampleEssayStale true`, published → `publicWillLazyRegenerate true`, draft → false
   - PATCH guide no-op: `generatedAt` **identical** (so sánh ISO/Date)
   - PATCH essay content: hash = `createSampleSourceHash` sau write; không ghi `sampleEssay`
   - PATCH essay hash-stale same sections (re-anchor): hash mới, `generatedAt` cũ, **200 dù T2 230 từ** (skip floor)
   - PATCH essay legacy-only: 404
   - PATCH đổi chữ T2 249 words: 400
   - GET essay hash-mismatch parseable: **200** `validity:'stale'` (không 404)
   - Guide `non_vi_script`: 400 `{issues}` (không persist)
   - `'sourceHash' in GET/PATCH body === false`
   - Generate persist CAS: đổi `sourceHash` giữa chừng → không overwrite
   - Spy: **zero** OpenAI / `getOrGenerate*` (constructor = `[db]` only)
   - Guard wiring: 7 names inherit class guards

9. **Verify:** `pnpm --filter @writebuddy/contracts test` rồi `pnpm --filter @writebuddy/api test` (full — script `:19` không hẹp được).

## Todo

- [x] Contracts file + export + tests (strict patch, 8 kinds, no hash leak)
- [x] Export `parseCollocationGroups` / `toCurrentCollocationGroups`
- [x] `getById` + tests
- [x] `AdminQuestionLearningContentService` GET/PATCH + tests
- [x] Controller routes (GET `:id` after crawl-status) + `HANDLER_NAMES`
- [x] `AdminModule` provider only
- [x] Full API test green

## Success Criteria

- [x] `GET :id` 200 metadata-only cho draft/published/archived; 404 bad id **và** missing doc (không 500)
- [x] 3 GET: 0 AI; stale-parseable 200+`validity` (helper riêng, **không** `currentEntry`); absent/unparseable 404; không lộ `sourceHash`
- [x] Essay legacy GET 200 `source:'legacy'`; PATCH 404
- [x] PATCH guide/collo không đổi essay hash; trả cascade; published flag true
- [x] PATCH essay restamp hash; re-anchor skip floor; no-op (parsed==parsed stored) không restamp `generatedAt`
- [x] Public generate persist CAS: hash đổi giữa chừng → không `$set` essay
- [x] `CollocationService` không nằm trong `AdminModule.providers`
- [x] crawl-status vẫn 200 (không bị `:id` nuốt)
- [x] contracts + full API tests green

## Risk Assessment

| Risk | L×I | Signal | Pre-decided response |
|------|-----|--------|----------------------|
| `GET(':id')` nuốt `crawl-status` | L×H | `GET crawl-status` 404 / `:id=crawl-status` | Move literal `GET('crawl-status')` trước; add regression test both routes |
| No-op restamp `generatedAt` → essay hash flip | M×H | Test no-op fail; public sample regen sau Save không đổi | Compare canonical JSON; skip `$set` |
| Import `collocation.service` kéo Nest/OpenAI vào admin unit | L×M | Test boot / circular import | Extract `collocation-model-output.ts` (same exports); service re-exports version |
| PATCH published guide → user spend | **known** | usage log sau visitor GET sample | Không auto-unpublish. Cascade flag + Phase 3 banner |
| 260815 Phase 2 tạo GET 404-on-stale trùng | M×H | 2 handlers / test conflict | **Amended lúc plan:** 260815 phase-02 = 3 POST only. Cook xác nhận không revert |
| Fake DB thiếu cache keys | M×M | findOne strips unknown fields | Seed `writingGuide` etc. trên FakeDoc |

## Security Considerations

- Routes inherit `AuthGuard` + `AdminGuard` (`admin.guard.ts` — `ADMIN_USER_IDS` fail-closed). Non-admin 403.
- Zod `.strict()` + generate-path parsers (`non_vi_script`, section ids, structure).
- Response = public surface + `validity`/`cascade`. Cấm `sourceHash`/`rawPayload`/`contentHash`.
- Server stamps `version`/`generatedAt`/`sourceHash`. Ignore/reject client spoof.
- Guide text = plain strings (cùng `checkGuideTextForForeignScript` qua parser). Không HTML.
- PATCH 0 token. Spend vector = **public** unauthenticated `GET .../sample-essay` sau stale published — document via `cascade`, không che.
- Không fetch URL từ PATCH (không SSRF).
- Archived writable admin-only; public 404 giữ nguyên.

## Next Steps

Phase 2 (web route + form extract) sau khi GET `:id` + contracts ship. Phase 2 **không** gọi 3 surface routes (Phase 3).
