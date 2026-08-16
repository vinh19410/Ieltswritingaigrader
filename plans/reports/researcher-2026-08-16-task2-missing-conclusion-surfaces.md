# Task 2 thiếu Conclusion — mọi surface user-visible

Date: 2026-08-16  
Scope: submit page (center sample + writing-guide pane). Rewrite ghi riêng (không nằm submit).  
Docs impact: none

## Verdict (1 câu)

Screenshot Intro + Body 1 + Body 2 (không Conclusion) **khớp writing-guide cache-serve theo `version` only** — `AIGuide` render `sections` as-is, không đòi `kind === 'conclusion'`. Center sample **không drop slot** Conclusion trên code hiện tại; 3 đoạn nhìn thấy = conclusion rỗng / dưới fold / React Query 5 phút stale, hoặc API 503 rồi user vẫn mô tả guide.

## Ba contract (đừng gộp)

| Surface | Discriminant | Task 2 bắt buộc | Enforce lúc generate? | Re-validate lúc read? |
|---|---|---|---|---|
| Writing guide | `sections[].kind === 'conclusion'` | intro + body×2 + conclusion + paraphrasing | Có — `hasTask2Framework` | **Không** — chỉ `version === GUIDE_SCHEMA_VERSION` |
| Sample essay | `sections[].id === 'conclusion'` | introduction, body1, body2, conclusion | Có — `normalize` + `validateWritingStructure` | Public GET: **hash only**, rồi `normalize` **throw 503**. Prewarm/framework: **có parse** |
| Rewrite (result page) | `paragraphs[].role === 'conclusion'` | introduction, body1, body2, conclusion | Có — role list + optional framework | N/A submit page |

`GUIDE_SCHEMA_VERSION = '2026-08-15-v2'` (`packages/contracts/src/writing-question-contracts.ts:59`).  
`IELTS_WRITING_FRAMEWORK_VERSION = '2026-08-15-v1'` (`apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:3`).

---

## Vì sao screenshot submit xảy ra

Layout thực tế: guide **trái**, editor giữa, collocations phải (`essay-submission-layout.ts:23-33`). User nói "right pane" = side panel, không phải cột phải.

### A. Writing-guide pane (leak chính, chắc)

1. `GET /writing-questions/:id/writing-guide` → `getOrGenerateGuide` (`writing-questions.controller.ts:54-67`).
2. Cache hit: `doc.writingGuide.version === GUIDE_SCHEMA_VERSION` → return `sections` **nguyên** (`writing-guide.service.ts:99-108`). Comment tự nhận: versioned cache, không structure check.
3. Prewarm / inventory **cùng predicate** — stamp v2 = cached, không AI (`writing-guide.service.ts:135,182-194`; `learning-content-prewarm.service.ts:158-160,190-203` — comment: "serving path gates on version alone").
4. FE `fetchWritingGuide` = `res.json()`, **không zod** (`api-client.ts:81-86`). staleTime **30 phút** (`server-state-query-options.ts:33-45`).
5. `AIGuide` switch `kind`; không có `conclusion` thì **không mount** Conclusion (`writing-guide-panel.tsx:156-188,171-172`). Generic/legacy title "Introduction/Body 1/Body 2" cũng ra đúng 3 khối (`303-333`).
6. Fallback `Task2Guide` **luôn** có "4. Conclusion" (`369-445`). Screenshot thiếu Conclusion ⇒ **AI cache hit**, không phải fallback / error.

Generate path **không** phải thủ phạm mới: `parseGeneratedWritingGuide` + `hasTask2Framework` đòi `conclusion === 1` (`writing-guide-model-output.ts:61-63,88-100`). Prompt cũng cứng 5 section (`writing-guide-prompt-builder.ts:81,93`). Persist chỉ sau validate (`writing-guide.service.ts:270-331`).

Vậy live 3-part + `version: 2026-08-15-v2` chỉ tồn tại nếu: (i) doc được stamp version mà không qua parser; (ii) `question.task !== 'task2'` lúc generate — parity **skip** (`writing-guide-model-output.ts:61-66` chỉ chạy exact `'task1'|'task2'`); (iii) FE còn cache 30 phút từ lần serve đó.

`hasTask2Framework` có từ commit `eb4a2800` (2026-08-14-v1). Mọi bump sau (→ v2 ở `2baa67df`) **lẽ ra** regen Task 2 qua parser. Predicate read vẫn serve rác nếu rác đã mang đúng stamp hiện tại.

### B. Center structured sample (slot vs content)

Default Task 2 **4 slot** gồm Conclusion (`structured-essay-form.tsx:36-41,66`). Form không ẩn slot rỗng.

Sample ON:

```
fillSampleSections(taskType, api.sections)
  = getDefaultSections(task2).map(id → content || "")
```

(`EssaySubmission.tsx:71-79,241-255`). Slot Conclusion **luôn còn**. Thiếu `id==='conclusion'` trên payload → **box rỗng** (min-h 100px), không biến mất.

Public serve (`sample-essay.service.ts:25-70`):

1. `currentEntry`: `sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION]` + `sourceHash` — **không parse**.
2. Hit → `toResponse` → `normalizeSampleEssaySections` (`sample-essay-model-output.ts:14-37`). 3 id / conclusion rỗng → **throw**.
3. Throw **trước** `try/catch` generate (`sample-essay.service.ts:35-36`) → **không** fallback legacy, **không** regen → controller 503 (`writing-questions.controller.ts:94-98`).
4. FE catch: toast, tắt sample, restore snapshot (`EssaySubmission.tsx:256-263`).

Lazy generate fail (`41-45`):

- Có `question.sampleEssay` → `toResponse` cùng `normalize`. Legacy 4-part OK; legacy 3-part / conclusion rỗng → throw tiếp (nuốt lỗi provider).
- Không legacy → rethrow → 503.

Framework generate/prewarm **có** parse trên cache (`sample-essay-framework.service.ts:249-255`). Asymmetry: prewarm coi 3-part là miss; public GET coi 3-part là hit rồi nổ.

Client: prefetch mount (`EssaySubmission.tsx:147-150`); toggle dùng cache nếu `< 5 phút` (`server-state-query-options.ts:9-13,241`). Cache 3-part cũ → 3 đoạn đầy + Conclusion **rỗng**.

Anchor generate lấy `writingGuide.sections` **không** `hasTask2Framework` (`sample-essay-framework.service.ts:262-276`, `sample-essay-prompt-builder.ts:51-52,74`). Guide 3-part vẫn prompt đủ 4 id (`43`). Generate mới không omit conclusion trừ khi parser bị bypass.

### C. Revision (không phải sample screenshot)

`?revise=true` + `revisionEssaySections` truthy → `getRevisionSections` **return as-is**, không merge default (`submit.$questionId.tsx:172-177`). 3 item → 3 box, mất slot Conclusion. `isRevision` tắt sample switch (`EssaySubmission.tsx:145`). Không giải thích screenshot sample-mode.

### D. Admin generate

Không có admin path ghi `writingGuide` / `sampleEssay` / `sampleEssayFrameworks`. Admin CRUD + migrate **cố ý không** `$set` các field cache (`migrate-writing-questions-dev-to-prod.ts:73-75`). Writer duy nhất: `WritingGuideService.generateAndPersistGuide`, `SampleEssayFrameworkService.generateEntry`.

### E. Rewrite (`role === 'conclusion'`) — không phải submit

Prompt Task 2 cứng 4 role gồm conclusion (`grading-rewrite-prompt-builder.ts:242-244,288-292`). Parse reject thiếu role (`grading-generated-rewrite-response.ts:64-74`). Test lock 3-part reject (`grading-generated-rewrite-response.test.ts:60-66`). Result page, không submit.

---

## Cache re-validate?

| Path | Re-validate structure on read? |
|---|---|
| Guide `getOrGenerateGuide` | **Không** — version string |
| Guide `prewarmQuestion` / `prewarmGuides` / learning-content-prewarm | **Không** — cùng version |
| Sample public `getOrGenerateSampleEssay` | Hash only; `normalize` throw (fail-closed 503, **không** miss+regen) |
| Sample framework `currentEntry` / `isEntryCurrent` / prewarm | **Có** — `parseGeneratedSampleEssay` |
| FE guide | Không — json + 30 phút |
| FE sample | Không — json + 5 phút |

---

## `question.sampleEssay` fallback khi lazy generate fail

`sample-essay.service.ts:41-45`: serve legacy nếu có. Cùng `normalize`. 4-part hợp lệ → user thấy sample (có thể pre-framework). 3-part/rỗng → throw, 503, FE tắt sample. Không silent 3-part.

---

## Bump version có bắt buộc để sửa live cache?

**Không bắt buộc** nếu sửa predicate read/prewarm (parse fail = miss + regen).

**Bắt buộc** nếu giữ `version === GUIDE_SCHEMA_VERSION` là cửa duy nhất. Live doc đã stamp `2026-08-15-v2` thì bump mới invalidate. `hasTask2Framework` đã có từ `2026-08-14-v1`; bump hiện tại **không** tự quét rác cùng stamp.

`IELTS_WRITING_FRAMEWORK_VERSION` **đừng bump** cho bug này. Sample prewarm đã parse. Public GET cần parse-as-miss, không phải rubric mới. Bump = regen **mọi** sample (token).

---

## Tests lock 4-part vs gap

**Đã lock generate/parse**

- `writing-guide-model-output.test.ts`: Task 2 valid 5 section; thiếu body; thiếu paraphrasing; extra generic. **Không** có case tên "missing conclusion" (cùng `missing_sections`).
- `ielts-writing-structure-validator.test.ts:53-62`: Task 2 `slice(0,3)` → `role_mismatch`.
- `sample-essay.service.test.ts:149-168`: extra/duplicate id throw. Fallback legacy dùng `validSections()` 4-part (`95-117`).
- `sample-essay-framework.service.test.ts`: fixture 4-part + conclusion. Skip khi hash+parse OK.
- `grading-generated-rewrite-response.test.ts:60-66`: Task 2 3 paragraph reject.
- `writing-guide.service.test.ts:99-117`: cache hit 5 section.

**Gap — không có test "cached 3-part Task 2 rejected on read"**

- `writing-guide.service.test.ts:74-97` **lock ngược**: generic 1-section + `GUIDE_SCHEMA_VERSION` **được serve**. Đây là regression lock cho leak.
- Không test guide cache intro+body+body (không conclusion) bị reject/regen.
- `SampleEssayService` không test 3-part current-version: hiện throw 503, không regen.
- **Không** file `sample-essay-model-output.test.ts`.
- `writingGuideResponseSchema` `min(1)`, **không** Task 2 parity (`writing-question-contracts.ts:204-206`). Contract test accept 1 body + conclusion + paraphrasing (`writing-question-contracts.test.ts:154-174`).
- FE không parse zod; không test AIGuide thiếu conclusion.

---

## Trade-off

| Option | Sửa screenshot guide? | Sửa sample 503/rỗng? | Token/cost | Complexity | Risk |
|---|---|---|---|---|---|
| **1. Re-validate on read** — `parseGeneratedWritingGuide` / `parseGeneratedSampleEssay` fail = miss+regen. Prewarm cùng predicate | Có (lazy per question) | Có (hết 503, hết box rỗng) | Chỉ doc hỏng | Thấp — gọi parser sẵn có | Thấp. Guide fail → 503 + `Task2Guide` (có conclusion) |
| **2. Bump `GUIDE_SCHEMA_VERSION` only** | Có sau regen | Không (sample khác key) | **Mọi** guide, kể cả 5-part tốt | Thấp | Cao cost. Prewarm bắt buộc. Không sửa public sample 503 |
| **3. Bump cả 2 version** | Có | Có (regen all sample) | Rất cao | Thấp | Overkill. Không khớp cause |
| **4. FE tự chèn Conclusion** | Che UI | Che UI | 0 | Trung | Che cache hỏng; sample content vẫn thiếu |
| **5. No-op / chỉ prewarm apply** | Không (prewarm skip v2 rác) | Không | 0 | 0 | Screenshot sống |

Adoption: parser + version cache đã production (`eb4a2800`, `04d125e3`). Không lib mới. Team đã biết pattern — sample framework đã làm đúng, guide + public sample quên.

---

## Recommendation (ranked)

1. **Làm option 1.** Một helper local, không abstraction mới:
   - `WritingGuideService.getOrGenerateGuide` + `prewarmQuestion` + prewarm inventory: sau version match, `parseGeneratedWritingGuide(doc.task, JSON.stringify({sections: doc.writingGuide.sections}))`. `!ok` → generate như stale. `learning-content-prewarm` **đừng** short-circuit chỉ vì version (`158-160`).
   - `SampleEssayService.currentEntry`: copy gate của framework (`sample-essay-framework.service.ts:249-255`). Invalid → `generateOnDemand`. Legacy fallback chỉ khi `normalize` OK.
2. **Test gap:** guide cache 3-part + current version → regen (đổi test `74-97` — đang lock serve rác). Sample public 3-part current-version → regen, không 503. Explicit `parseGeneratedWritingGuide` missing conclusion.
3. **Không bump** `2026-08-15-v2` / `2026-08-15-v1` trừ khi muốn fleet regen mọi doc tốt. Option 1 sửa live stamp hiện tại.
4. Không đụng rewrite / FE slot / admin.

Cause-aligned: generate đã đúng; **read/prewarm quên parser**. Rẻ nhất = dùng lại parser lúc read.

---

## Source credibility

- Code + test trong repo (primary).
- Git: `hasTask2Framework` từ `eb4a2800`; guide v2 từ `2baa67df`; sample public `currentEntry` hash-only từ `04d125e3`; framework parse từ `3d43fa40`.
- Không đọc live Mongo / `dump/writing_questions.bson`. Không chứng minh bao nhiêu doc v2 đang 3-part — chỉ chứng minh path **sẽ serve** nếu chúng tồn tại (`writing-guide.service.test.ts:74-97`).

---

## Limitations

- Không query Atlas/prod.
- Không chứng minh `task` string lệch `'task2'` trên doc thật.
- Không đo % screenshot = guide-only vs conclusion dưới fold.
- Rewrite/result ngoài submit; ghi để tách discriminant.

---

## Unresolved questions

1. Prod `writing_questions` có bao nhiêu Task 2 `writingGuide.version === '2026-08-15-v2'` mà `sections` không có `kind === 'conclusion'`?
2. Những doc đó `task` có đúng `'task2'` không?
3. Screenshot center: Conclusion box rỗng / dưới fold, hay đúng 3 slot (revision / FE cũ)?

Status: DONE  
Summary: Guide pane omit Conclusion vì cache-serve theo version, không re-run `hasTask2Framework`; FE map as-is. Sample API hiện tại không trả 3-part (normalize throw 503); slot Conclusion luôn có; box rỗng chỉ từ client cache 3-part. Fix rẻ: parse-on-read, không bump version.  
Concerns/Blockers: `writing-guide.service.test.ts:74-97` đang lock serve cache không 4-part — phải đổi khi fix.  
Unresolved questions: 3 câu trên (cần Mongo prod).
