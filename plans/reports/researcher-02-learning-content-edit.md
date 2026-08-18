# Researcher-02 — Admin edit writing guide / collocations / sample essay

Date: 2026-08-17  
Scope: store + public serve + safe admin PATCH (no generate)  
Docs impact: none (research only)  
Plan overlap: `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/` (todo, chưa ship)

## Verdict

3 surface = subdoc trên `writing_questions`. Public GET = published-only + lazy generate. Admin **chưa** có GET/PATCH/POST cho 3 surface. Edit an toàn = 3 verb-route `PATCH /admin/questions/:id/{writing-guide|collocations|sample-essay}`, validate bằng parser hiện có, stamp version server-side, **không** nhận/trả `sourceHash`/`rawPayload`/`contentHash`. Sửa guide/collocations → essay `sourceHash` mismatch → public GET bài mẫu **sẽ spend regen**. Sequence sau (hoặc cùng PR với) GET review của plan 260815.

**Khuyến nghị xếp hạng:** (1) 3 PATCH riêng + GET review 200+`validity` — chọn. (2) 1 PATCH union. (3) Nhét vào `PATCH :id`. (4) Auto-unset/regen essay khi sửa guide — loại.

---

## 1. Mongo field shapes

Collection: `writing_questions`. Importer **không** seed 3 cache (`build-writing-question-document.ts:7-25`). Cache chỉ xuất hiện sau generate/prewarm.

### 1.1 `writingGuide`

```
writingGuide: {
  sections: GuideSection[],   // discriminated union `kind`
  generatedAt: Date,
  version?: string            // phải === GUIDE_SCHEMA_VERSION ('2026-08-16-v1')
}
```

Evidence: service write `writing-guide.service.ts:347-354`; type `31:43`; contract `writing-question-contracts.ts:62,196-213`.

`GuideSection.kind` (`:196-205`):

| kind | fields | task |
|---|---|---|
| `intro` | paraphraseHint, thesisHint | T2 |
| `body` | title, topicSentence, ideas[1-2]{idea,explain,example,effect}, connector?, collocations[] (legacy, generate strip rỗng) | T2 |
| `conclusion` | summary, restate | T2 |
| `paraphrasing` | chains: string[][] (mỗi chain ≥2) | T2 |
| `t1-introduction` | paraphraseHint | T1 |
| `t1-overview` | visualType enum, overviewHint | T1 |
| `t1-body` | title, dataGrouping, comparisonFocus | T1 |
| `generic` | title, content, items? | fallback |

T2 persist/read đòi đúng 5 role (`writing-guide-model-output.ts:106-118`). T1 đòi đúng 4 section + title Body 1/2 (`:128-138`). Zod **không** max-length string (limit nằm prompt).

### 1.2 `collocationSuggestions`

```
collocationSuggestions: {
  groups: { category: string, items: { phrase, meaning }[] }[],
  generatedAt: Date,
  version?: string            // phải === COLLOCATION_PROMPT_VERSION ('2026-08-15-v1')
}
```

Evidence: write `collocation.service.ts:169-171`; type `:33-37`; contract `collocation-contracts.ts:3-20`. Parse serve đòi groups non-empty + mỗi group items non-empty (`:331-365`).

### 1.3 `sampleEssay` (legacy) vs `sampleEssayFrameworks`

```
sampleEssay?: {                          // pre-framework; public fallback khi gen fail
  sections: { id, content }[],
  generatedAt: Date
}

sampleEssayFrameworks?: {
  [IELTS_WRITING_FRAMEWORK_VERSION]: {   // hiện '2026-08-16-v1'
    sourceHash: string,                  // sha256 — KHÔNG expose
    sections: { id, content }[],
    generatedAt: Date
  }
}
```

Evidence: `sample-essay-types.ts:4-36`; write `sample-essay-framework.service.ts:234-239`; version `ielts-writing-framework.ts:3`.

Section ids cứng (`sample-essay-model-output.ts:8-12`):

- T1: `introduction`, `overview`, `body1`, `body2`
- T2: `introduction`, `body1`, `body2`, `conclusion`

`sampleAnswer` (string trên question, admin form `admin-question-form-dialog.tsx:345`) **không** phải sample essay AI. PATCH `:id` đã sửa được field này. Đừng gộp.

### 1.4 `sourceHash` inputs

`createSampleSourceHash` (`sample-source-identity.ts:32-42`) hash:

- `task`
- `type` (normalized)
- `prompt` (whitespace-normalized)
- `imageUrl` (normalized)
- `writingGuideDigest` = sha256(JSON.stringify(toàn bộ `writingGuide`)) hoặc `'absent'`
- `collocationDigest` = tương tự cho `collocationSuggestions`

**Không** hash: `title`, `sourceUrl`, `updatedAt` (interface có, test xác nhận ignore — `sample-source-identity.test.ts:14-22`).

Digest gồm cả `generatedAt` + `version`. Mọi byte đổi trên guide/collocations → hash đổi (`:32-53` test).

---

## 2. Public GET vs lazy generate + published-only

### 2.1 Routes

`WritingQuestionsController` (`writing-questions.controller.ts:54-99`) — **không** `AuthGuard`/`AdminGuard`. Global guard chỉ `ThrottlerGuard` 60/min (`app.module.ts:41-45,73-75`).

| GET | service | miss / stale | not published / bad id |
|---|---|---|---|
| `/writing-questions/:id/writing-guide` | `getOrGenerateGuide` | AI + persist | **404** (`:58-59`) |
| `/writing-questions/:id/collocations` | `getOrGenerateSuggestions` | AI + persist (serve-stale nếu regen fail + parse được) | **404** (`:74-75`) |
| `/writing-questions/:id/sample-essay` | `getOrGenerateSampleEssay` | AI framework gen (deps guide+collocations trước) | **404** (`:90-91`) |

Gen fail sau khi question tồn tại → **503** (`:66,82,98`), không 404.

Mọi read/write filter `status: 'published'` (`writing-guide.service.ts:23,93-96,349`; `collocation.service.ts:13,72-75,169`; `sample-essay.service.ts:12,29-32`; `sample-essay-framework.service.ts:18,140,227`). Draft/archived = public 404. Question list/detail public cũng published-only (`writing-questions.service.ts:9,36-38,75`).

### 2.2 Freshness predicates (public serve)

| Surface | Cache hit khi | Miss → |
|---|---|---|
| Guide | `version === GUIDE_SCHEMA_VERSION` **và** `isCachedWritingGuideCurrent` (re-parse framework) `writing-guide.service.ts:99-104,242-247` | lazy gen |
| Collocations | `version === COLLOCATION_PROMPT_VERSION` **và** `toCurrentCollocationGroups` `collocation.service.ts:81-90` | lazy gen; fail → serve stale parseable `:176-191` |
| Essay | `sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION].sourceHash === createSampleSourceHash(doc)` **và** normalize/parse OK `sample-essay.service.ts:78-91` | `generateOnDemand`; T1 fail → first clean other-version/legacy; T2 fail → legacy `sampleEssay` nếu normalize được `:42-58` |

Essay gen neo guide+collocations (`sample-essay-framework.service.ts:145-154,262-276`). Guide fail → throw. Collocation fail → essay không anchor vocab.

Prewarm CLI cùng predicate; published-only (`learning-content-prewarm.service.ts` order guide → collocations → essay).

### 2.3 Public FE empty/error

Không có `sample-essay-panel.tsx`. 3 pane:

| UI | miss/error | file |
|---|---|---|
| Guide | error → static `Task1Guide`/`Task2Guide` (không 404 page) | `writing-guide-panel.tsx:111-119` |
| Collocations | error/empty → static fallback groups | `collocation-suggestions-panel.tsx:119-134` |
| Sample | `enabled: false` query; user bật switch mới fetch; fail → toast + revert, **không** fallback bài | `EssaySubmission.tsx:48-55,219-263`; form `structured-essay-form.tsx:83-96` |

Guide/collocations staleTime 30m; sample 5m (`server-state-query-options.ts:33-55,208-220`). Fetch sample xong invalidate guide+collocations (`EssaySubmission.tsx:250-254`) vì essay neo cache hiện tại.

Custom / `fallback-*` id: không fetch (`:5-7,82-84,208-209`).

---

## 3. Admin hiện tại + sourceHash khi edit

Admin controller `@UseGuards(AuthGuard, AdminGuard)` (`admin-writing-questions.controller.ts:52-53`). `AdminGuard` = Clerk `userId` ∈ `ADMIN_USER_IDS` (`admin.guard.ts:21-28`).

Có: CRUD question, status, image, crawl. **Không** có route 3 surface. `AdminWritingQuestionDocument` **không** khai báo 3 cache field (`admin-writing-questions.service.ts:57-79`). `toResponse` không trả `rawPayload`/`contentHash` (`:510-526`; contract cấm `:26-28`). Test assert `'rawPayload' in created === false` (`admin-writing-questions.service.test.ts:208`).

`PATCH /admin/questions/:id` chỉ metadata (`admin-writing-questions-contracts.ts:93-114`). Đổi `task|type|prompt|imageUrl` → recompute `contentHash` (`HASH_INPUT_FIELDS` `:48-55,251-261`) — **không** `$unset` 3 cache.

Hệ quả:

| Admin đổi | Guide/collocations cache | Essay framework |
|---|---|---|
| `title` / `sourceUrl` / `sampleAnswer` | giữ | hash **không** đổi (title/url không vào hash) |
| `prompt` / `task` / `type` / `imageUrl` | giữ (có thể lệch đề) | hash mismatch → public GET sample **lazy regen (paid)** |
| Sửa `writingGuide` / `collocationSuggestions` (nếu có PATCH) | version giữ nếu stamp đúng | hash mismatch → stale; public GET sample regen |

Verified: `sample-source-identity.ts:39-40` + test `:32-53`; `sample-essay.service.ts:80`. Plan 260815 Finding 5 cùng kết luận: regen guide → essay stale.

`CollocationService` **chưa** export từ `WritingQuestionsModule` (`writing-questions.module.ts:22`) — plan 260815 Finding 1. PATCH không cần service generate nếu admin service `$set` trực tiếp.

---

## 4. Overlap plan 260815 GET review

Plan todo. Phase 2 (`phase-02-api-admin-generate-review-endpoints.md:17-18`):

```
GET  /admin/questions/:id/writing-guide|collocations|sample-essay   cached-read, 0 AI
POST /admin/questions/:id/generate-…?force=                         get-or-generate
```

GET validity = public predicate. Stale-version / unparseable / stale-hash → **404**. Essay legacy → 200 + `source: 'legacy'`. Response reuse 3 public schemas.

Phase 3 dialog read-only, empty = "Chưa có — bấm Tạo" (`phase-03:19`).

**Xung đột với PATCH edit:**

1. Cùng file controller/contracts/dialog. Ship PATCH **sau hoặc cùng** GET; **không** implement POST generate trong request này.
2. GET 404 khi stale-hash → admin **không load** bài cũ để sửa. Edit cần bytes.
3. Phase 3 "read-only" — edit là extension, không lặng lẽ đảo quyết định generate/review. Dialog: view + "Sửa" khi `validity === 'current'|'stale'`.
4. Flags `hasWritingGuide|hasCollocations|hasSampleEssay` (phase 1) phải cập nhật sau PATCH (invalidate list).
5. Force-regen cascade copy vẫn đúng sau PATCH guide (essay stale).
6. Không viết `sampleEssay` legacy. PATCH chỉ `sampleEssayFrameworks[version]`.
7. Generation writes **không** bump `updatedAt` (plan regression). Admin PATCH surface **nên** bump `updatedAt` (giống `update()` `:255-257`) — human edit, không phải gen.

**Sửa nhỏ đề xuất cho GET review (nếu edit ship cùng epic):** 200 + `validity: 'current'|'stale'|'legacy'` khi còn parse được; 404 chỉ khi **không có bytes / unparseable**. Badge vẫn `validity === 'current'`. Không phá "GET không spend".

---

## 5. Trade-off — PATCH contract

| Option | Perf / spend | Complexity | Maintenance | Cost | Fit |
|---|---|---|---|---|---|
| **A. 3 PATCH verb-route** | 0 AI; 1 surface/request | thấp; precedent `POST :id/remove-watermark` `:207` | DRY với GET review + zod sẵn | 0 token | **best** — khớp plan path |
| B. 1 PATCH `:id/learning-content` union | 0 AI; payload lớn | 1 route, 3 schema | khó partial + cascade message | 0 | ok nếu sợ route nở |
| C. Nhét vào `PATCH :id` | 0 AI | trộn metadata + AI | `contentHash` / `toResponse` dễ lộ field cấm | 0 | **reject** — contract cố ý tách |
| D. PATCH + auto-unset/regen essay | spend hoặc mất bài | cascade ẩn | public user trigger regen | cao nếu published | **reject** — request cấm generate |

Adoption: A reuse schema đã ship; breaking-change = 0 (route mới). Plan 260815 chưa merge → ownership controller rõ nếu 1 PR. Abandon risk thấp (verb-route đã có).

### 5.1 Contract đề xuất (chọn A)

```ts
// packages/contracts — KHÔNG nhận questionId/generatedAt/version/sourceHash
adminWritingGuidePatchSchema = z.object({
  sections: z.array(guideSectionSchema).min(1),
})
adminCollocationsPatchSchema = z.object({
  groups: z.array(collocationGroupSchema).min(1),
})
adminSampleEssayPatchSchema = z.object({
  sections: z.array(sampleEssaySectionSchema).min(1),
})

// response = public schema + validity (nếu GET review cũng thêm)
// essay: sampleEssayResponseSchema  — không sourceHash
// kèm cascade?: { sampleEssayStale: boolean, publicWillLazyRegenerate: boolean }
```

Routes (cùng `AuthGuard+AdminGuard`):

```
PATCH /admin/questions/:id/writing-guide
PATCH /admin/questions/:id/collocations
PATCH /admin/questions/:id/sample-essay
```

Server:

1. `requireObjectId` → 404 (pattern `:481-484`).
2. **Không generate.** Field cache absent → **404** ("chưa có — Generate").
3. Validate:
   - Guide: `parseGeneratedWritingGuide(task, JSON.stringify({sections}))` — structure + `non_vi_script` (`writing-guide-model-output.ts:23-68`). Fail → 400 `{ issues }`.
   - Collocations: `parseCollocationGroups` (export hoặc duplicate thin wrapper từ `collocation.service.ts:331`). Fail → 400.
   - Essay: `normalizeSampleEssaySections` + `validateWritingStructure({ generationMode: false })` (`ielts-writing-structure-validator.ts:81-82` — floor 150/250, không 145/210). Fail → 400. **Không** đòi `MIN_VERBATIM_COLLOCATIONS` (admin có thể bớt phrase).
4. `$set` + stamp **server**:
   - guide: `{ sections, generatedAt: now, version: GUIDE_SCHEMA_VERSION }`
   - collocations: `{ groups, generatedAt: now, version: COLLOCATION_PROMPT_VERSION }`
   - essay: `sampleEssayFrameworks.${IELTS_WRITING_FRAMEWORK_VERSION} = { sourceHash: createSampleSourceHash(docSauGuide/Collo), sections, generatedAt: now }`
5. Check `matchedCount === 1`.
6. `$set updatedAt`. **Không** đụng `contentHash` / `rawPayload`.
7. Guide/collocations PATCH: **không** `$unset` essay. Trả `cascade.sampleEssayStale=true`. Published → `publicWillLazyRegenerate=true` (cảnh báo spend).
8. Essay PATCH khi hash đang stale: **cho phép** — đây là cách QC gắn lại hash.
9. Archived: cho PATCH (sửa nội dung lưu trữ) hoặc 409 — xếp: **cho PATCH**, disable generate (plan Finding 15). Public vẫn 404.
10. Client **không** gửi `version`/`sourceHash`/`generatedAt`. Spoof bỏ.

Không throttle hẹp như POST generate (không burn token). Global 60/min đủ.

Implement trong `AdminWritingQuestionsService` + import parser. Không gọi `getOrGenerate*`. Tránh DI `CollocationService` (Finding 1) cho PATCH-only.

### 5.2 Empty / missing UX (xếp hạng)

| Case | API | Admin FE |
|---|---|---|
| Question không tồn tại | 404 | list đã ẩn |
| Cache absent | GET 404; PATCH 404 | empty state "Chưa có — Generate" — **không** form edit, **không** 404 cả trang `/admin/questions` |
| Unparseable | GET 404; PATCH 404 | empty + "cache hỏng — Generate lại" |
| Stale-hash essay (parse được) | **GET 200 + validity:'stale'** (sửa plan 404) | banner stale + form edit / Generate |
| Legacy `sampleEssay` only | GET 200 + `source:'legacy'` (plan) | view-only + "Generate framework để sửa" — PATCH không ghi legacy |
| Public user miss | lazy gen hoặc 404/503 | n/a |
| Public FE error | 503/error | static fallback guide/collocations; sample toast |

**Không** dùng HTTP 404 cho trang admin. 404 chỉ REST resource surface.

Public empty ≠ admin empty: public giấu miss bằng fallback/gen; admin phải thấy sự thật cache.

---

## 6. Security

| Control | Cách |
|---|---|
| AuthZ | Route trên controller đã `AuthGuard + AdminGuard`. Non-admin 403 (`admin.guard.ts:25-27`) |
| Validation | Zod contracts + parser generate-path (script leak, framework parity, section ids) |
| Không lộ | Response = public surface schema. Cấm `sourceHash`, `rawPayload`, `contentHash`. `toResponse` hiện tại đã strip (`:510-526`) |
| Không nhận | Client không set version/hash/generatedAt |
| Injection | Guide/collocations/essay là string render text, không HTML. Vẫn chạy `checkGuideTextForForeignScript` |
| Spend | PATCH 0 AI. Cảnh báo: PATCH guide trên **published** → visitor kế `GET .../sample-essay` **unauthenticated** lazy gen (`writing-questions.controller.ts:86-99` không auth) |
| DoS body | Optional `.max()` per string (2k guide leaf, 8k essay section) — hardening, không block v1 |
| SSRF | Không fetch URL từ PATCH surface |

---

## 7. Ranked recommendation

1. **Làm:** 3 PATCH verb-route + validate parser + stamp version + essay write kèm `sourceHash` mới + cascade flag. GET review trả `validity` khi còn bytes. FE dialog: empty-state nếu absent; edit nếu current/stale. Sequence sau/cùng phase 2 plan 260815; **cấm** POST generate trong scope này.
2. **Không làm:** nhét vào `PATCH :id`; auto-regen; ghi legacy `sampleEssay`; expose hash; 404 cả trang admin.
3. **Follow-up (ngoài scope):** `PATCH :id` đổi prompt/image nên warn + optional `$unset` 3 cache (hiện essay stale + guide cũ lệch đề). Unpublish trước khi sửa surface published nếu muốn chặn spend.

Architectural fit: Nest admin controller + zod contracts + Mongo subdoc hiện có. Team đã có verb-route + AdminGuard. Không thêm queue/job.

---

## 8. Limitations

- Không đọc live Mongo prod (chỉ schema/code/test/plan).
- Không đo latency/token thực tế PATCH (0 AI — không cần).
- Plan 260815 line số service có thể lệch sau implement (phase 1 chưa ship). Cite ở đây = code **hiện tại**.
- `generationMode: false` cho PATCH essay = floor 250 T2 — admin rút ngắn dưới 250 sẽ 400. Nếu product muốn bài mẫu ngắn hơn, phải hỏi (user chưa confirm).
- Chưa audit XSS nếu sau này render markdown.

---

## Unresolved questions

1. PATCH essay dưới word floor official — reject (khuyến nghị) hay nới `generationMode: true`?
2. GET review stale-hash: sửa plan sang 200+`validity` (khuyến nghị) hay giữ 404 + endpoint `?includeStale=1`?
3. PATCH guide trên published: cho luôn + warning, hay 409 đến khi unpublish / confirm query?
4. Archived: cho PATCH hay read-only?

---

Status: DONE_WITH_CONCERNS  
Summary: 3 surface là cache subdoc published-only; public GET lazy-gen; admin edit an toàn = 3 PATCH verb-route validate parser, không generate. Sửa guide/collocations làm essay stale và user public sẽ spend regen.  
Concerns/Blockers: Plan 260815 GET 404-on-stale mâu thuẫn load-để-sửa; sequence phụ thuộc GET review; published PATCH guide = spend vector công khai.
