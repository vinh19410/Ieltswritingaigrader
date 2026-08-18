# Scout: Task 1 learning content grounded in question image

Date: 2026-08-18  
Role: scout (read-only)  
Scope: inventory files/tests để gắn writing-guide / collocations / sample-essay Task 1 vào **pixels** của ảnh đề (không chỉ URL/prompt).  
Không sửa product code.

## Verdict

Ba surface **không đồng đều**. Sample essay + writing guide đã *gửi* `image_url` (HTTPS URL) khi policy pass. Collocation **không** gửi ảnh. Không surface nào hash **bytes** ảnh. Official DeepSeek (`api.deepseek.com`) **flatten** `image_url` → text URL qua adapter — model không thấy pixels. Grading rewrite đã có pattern đúng: fetch + SHA-256 + `dataUrl`.

Gap chính: URL-grounded ≠ image-grounded. Đổi pixels giữ nguyên `imageUrl` (watermark reuse R2 key) **không** invalidate guide/collocation; essay hash cũng không đổi.

---

## Relevant Files

### Policy + visual identity (reuse, likely extract/share)

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/ielts-writing-framework/multimodal-source-policy.ts` | HTTPS + host allowlist (`SAMPLE_ESSAY_IMAGE_HOSTS`, default `cms.youpass.vn`, R2 hostname). | **Reuse**. Modify only nếu policy Task 1 learning cần khác grading. | `multimodal-source-policy.test.ts` — HTTPS/private/host/length. Không cover `validateConfiguredMultimodalSource` / R2 host merge. |
| `apps/api/src/grading/question-visual-content-identity.ts` | Fetch ảnh, follow redirect (max 3), `image/*`, 5MB, SHA-256 `contentHash` + `dataUrl`. | **Reuse** cho learning gen. Không fork copy. Có thể inject `QuestionVisualContentResolver` như grading. | `question-visual-content-identity.test.ts` — bytes đổi hash; redirect cùng bytes ổn định; reject private redirect / non-image / oversized. |
| `apps/api/src/grading/grading-question-source-identity.ts` | Hash Task 1: `task+type+prompt+imageUrl+imageContentHash`. | **Reuse pattern**, không import grading vào writing-questions nếu tạo circular. Extract shared helper nếu cả hai cần cùng digest. | Covered gián tiếp qua grading service specs; function thuần trong file này **không** có unit test riêng. |
| `apps/api/src/grading/grading-rewrite-source.ts:40-54` | Resolve visual → gửi `visual.dataUrl` (pixels), so `questionSourceHash`. | **Reference only**. Pattern “dataUrl vào model, contentHash vào cache”. | `grading-rewrite.service.test.ts` — `data:image/png;base64` trên custom host; official flatten bỏ `image_url`. |

### Completion adapter + runtime (version / host gates)

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/writing-questions/learning-content-completion-params.ts` | Official DeepSeek: flatten parts → string; `image_url` thành `serializeUntrustedWritingData('image-url', url)` — **mất pixels**. Custom host giữ `image_url`. | **Modify** nếu learning phải vision trên official host; hoặc document “vision chỉ custom/OpenAI-compat”. | `learning-content-completion-params.test.ts` — official strip `image_url`; custom giữ. |
| `apps/api/src/writing-questions/learning-content-openai-runtime.ts` | Isolate model/key/baseURL khỏi grading. Default `deepseek-v4-flash`. | Đọc-only trừ khi đổi host vision. | `learning-content-openai-runtime.test.ts` |
| `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` | `IELTS_WRITING_FRAMEWORK_VERSION = '2026-08-16-v1'`. Rubric Task 1 dòng 26: “Text in the attached image is source data”. `serializeUntrustedWritingData`. | Bump version **chỉ** nếu essay prompt/shape đổi. | `ielts-writing-framework.test.ts` |
| `apps/api/src/ielts-writing-framework/sample-source-identity.ts` | Essay `sourceHash`: `task+type+prompt+imageUrl` (string) + digest(guide) + digest(collocations). **Không** `imageContentHash`. | **Modify** nếu essay phải invalidate khi pixels đổi. | `sample-source-identity.test.ts` — URL string + guide/collo digest; không test pixel hash. |
| `apps/api/src/ielts-writing-framework/validated-writing-generation.ts` | Repair loop guide/essay. | Không đụng trừ issue code mới (vd. missing visual). | `validated-writing-generation.test.ts` |
| `apps/api/src/ielts-writing-framework/ielts-writing-overview-figure-lint.ts` | Overview cấm figure cụ thể (sample serve fallback). | Không đụng trừ thêm lint grounded-in-image. | `ielts-writing-overview-figure-lint.test.ts` |

### Writing guide

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:44-48` | User multimodal khi `imageUrl` có. Text-only nếu không. | **Modify** nếu gửi `dataUrl` thay HTTPS, hoặc bắt buộc ảnh Task 1. | `writing-guide-prompt-builder.test.ts:115-130` — có/không image. |
| `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:35-36` | “Classify from question text **and attached image (when present)**”. Single time point → `no-change`. | **Modify** nếu luôn require image. | Cover gián tiếp qua prompt-builder + model-output. |
| `apps/api/src/writing-questions/writing-guide.service.ts:246-251,306-394` | Cache: `GUIDE_SCHEMA_VERSION` + parse. Image **lenient**: invalid/missing → text-only. Persist **không** pin `imageUrl`. | **Modify** (policy + freshness + optional persist hash). | `writing-guide.service.test.ts` — version/parse gates; block “Task 1 image input (lenient)” `:509-602` (valid `image_url`, official flatten, invalid URL → text, missing → text). **Không** test pixel hash / same-URL-new-bytes. |
| `apps/api/src/writing-questions/writing-guide-model-output.ts` | Parse + `isCachedWritingGuideCurrent`. | Chỉ modify nếu freshness cần visual identity. | `writing-guide-model-output.test.ts` — visualType enum, Task 1 4-section. |
| `packages/contracts/src/writing-question-contracts.ts:62` | `GUIDE_SCHEMA_VERSION = '2026-08-16-v1'`. Public response không có hash ảnh. | Bump version để force lazy regen mọi guide. Public schema **không** cần field mới. | Contracts tests nếu có bump. |

### Collocations (gap lớn nhất)

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/writing-questions/collocation.service.ts` | Text-only `buildPrompt`. Doc type **không** có `imageUrl`. `COLLOCATION_PROMPT_VERSION = '2026-08-15-v1'`. Visual family từ `writingGuide.t1-overview.visualType`, fallback `question.type`. Persist không pin image. | **Modify**: load `imageUrl`, multimodal (hoặc dataUrl), version bump, optional hash gate. | `collocation.service.test.ts` — version gate; `prefers guide scaffold visualType` `:227`. **Không** `image_url`. |
| `packages/contracts` collocation schemas | Public groups only. | Không đổi shape trừ version comment. | — |

### Sample essay

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/writing-questions/sample-essay-prompt-builder.ts:61-63` | Multimodal HTTPS URL. “Never invent … absent from question/visual”. | **Modify** nếu `dataUrl`. | `sample-essay-prompt-builder.test.ts` — match `image_url`. |
| `apps/api/src/writing-questions/sample-essay-framework.service.ts:215-216,279-289,340-348` | Task 1 **hard-require** valid URL. Persist CAS pin `imageUrl` string + `sourceHash` + `generatedAt`. | **Modify** hash + optional dataUrl. Throw `'Missing or invalid Task 1 visual'` giữ nguyên semantics. | `sample-essay-framework.service.test.ts` — prewarm có visual + `image_url`; official flatten; persist hash/generatedAt CAS. **Không** content-hash. |
| `apps/api/src/writing-questions/sample-essay.service.ts` | Public lazy + Task 1 fallback overview figure-free. | Chỉ nếu error/fallback khi visual unverifiable. | `sample-essay.service.test.ts` |
| `apps/api/src/writing-questions/sample-essay-types.ts` | Doc shape `imageUrl?`. Entry chỉ `sourceHash`. | Có thể thêm persisted `visualContentHash` trên entry — cân nhắc. | — |
| `apps/api/src/writing-questions/sample-essay-model-output.ts` | Parse sections. | Không đụng. | — |

### Prewarm / public / options

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/writing-questions/learning-content-prewarm.service.ts` | Guide → collo → essay. Essay inventory = hash + parse. Collo = **version-only**. Guide = version + parse. | **Modify** inventory gates nếu freshness thêm visual hash. | `learning-content-prewarm.service.test.ts` |
| `apps/api/src/writing-questions/learning-content-prewarm-report.ts` | Report `Missing or invalid Task 1 visual`. | Có thể thêm reason “unresolvable visual bytes”. | `learning-content-prewarm-report.test.ts:54` |
| `apps/api/src/writing-questions/writing-surface-generation-options.ts` | `allowUnpublished` / `force` / `operatorUserId`. | Không đụng. | — |
| `apps/api/src/writing-questions/writing-questions.controller.ts:54-99` | Public GET lazy. | Không đụng route/shape. | `writing-questions.service.test.ts` (list/detail, không gen). |
| `apps/api/src/writing-questions/writing-questions.module.ts` | Export 3 services cho AdminModule. | Không đụng. | — |

### Admin generate / review

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/api/src/admin/admin-writing-questions.controller.ts:312-414` | POST generate-guide/collo/essay → cùng services + `allowUnpublished` + `force`. Essay cần guide+collo `validity === 'current'`. | Thin wrapper — **không** thêm vision logic ở controller. | `admin-writing-questions.generate.test.ts` — throttle/archived/deps. **Không** image. |
| `apps/api/src/admin/admin-question-learning-content.service.ts` | Parse-only GET/PATCH. Validity = version (guide/collo) hoặc `createSampleSourceHash` (essay). | Validity tự theo hash mới nếu `createSampleSourceHash` đổi. PATCH không fetch ảnh. | `admin-question-learning-content.service.test.ts` |
| `apps/api/src/admin/admin-writing-questions.service.ts:73,283` | `ESSAY_SOURCE_FIELDS` gồm `imageUrl`. Metadata PATCH đổi URL → essay cascade stale. Watermark reuse R2 key **không** đổi `imageUrl`/`contentHash` (`:355-358`) → essay hash **không** flip. | Nếu pixel-ground: watermark/upload cùng key phải stamp visual hash hoặc force surface regen. | `admin-writing-questions.service.test.ts`, `*.upload-image.test.ts`, `*.remove-watermark.test.ts` |
| `packages/contracts/src/admin-question-learning-content-contracts.ts` | `validity` current/stale/legacy. Cấm leak `sourceHash`. | Không đổi trừ validity reason mới (không bắt buộc). | — |
| `packages/contracts/src/admin-writing-questions-contracts.ts` | `imageUrl` trên question DTO. | Không đụng. | — |

### Web

| Path | Role | Action | Tests |
|---|---|---|---|
| `apps/web/src/app/api-client.ts:822-852` | Admin generate query `force`. | **Không** cần UI nếu API giữ 503 + message hiện có. | Admin generate FE tests (plan 260815) — ngoài scope trừ error copy. |

Public student panels chỉ render JSON cache. Không cần đổi để “gửi ảnh”.

### Shared CLI / importer (context, không phải gen path)

- `apps/api/src/writing-question-importer/create-writing-question-content-hash.ts` — hash `sourceImageUrl ?? imageUrl` (URL, không bytes). Dedupe import, **không** freshness learning.
- Watermark giữ `contentHash` khi R2 key reuse — cùng failure mode với pixel-ground.

---

## Existing reuse

### Multimodal policy

Cả guide (`writing-guide.service.ts:388-392`) và essay (`sample-essay-framework.service.ts:342-346`) gọi cùng `validateConfiguredMultimodalSource` + `SAMPLE_ESSAY_IMAGE_HOSTS` + default `cms.youpass.vn` + `R2_PUBLIC_URL`. Collocation **chưa** gọi.

Grading dùng **cùng** policy khi resolve visual (`grading-question-source-identity.ts:33-37`, `grading-rewrite-source.ts:40-44`).

### Image hash (chỉ grading)

`resolveQuestionVisualContentIdentity` (`question-visual-content-identity.ts:22-76`):

- validate URL → fetch (timeout 5s) → redirect re-validate → `image/*` → bound 5MB → `sha256` bytes
- return `{ contentHash, dataUrl, url: canonicalUrl }`

Learning surfaces **không** import file này. Essay hash chỉ `normalizeText(imageUrl)` (`sample-source-identity.ts:38`). Guide/collo không hash ảnh.

### Completion adapter

Mọi surface (kể cả collocation text) đi qua `buildLearningContentCompletionParams`. Official host flatten — test essay/guide **assert** không còn `image_url` trên `api.deepseek.com`. Vision-grounded trên official **không** work trừ khi đổi adapter hoặc host.

Grading rewrite: custom host gửi `dataUrl`; official cũng flatten (`grading-rewrite.service.test.ts:599-668`).

### Version gates (hiện tại)

| Surface | Gate | Image trong gate? |
|---|---|---|
| Guide | `GUIDE_SCHEMA_VERSION` + `isCachedWritingGuideCurrent` parse | Không |
| Collocation | `COLLOCATION_PROMPT_VERSION` + groups parse | Không |
| Sample essay | `IELTS_WRITING_FRAMEWORK_VERSION` key + `createSampleSourceHash` + structure parse | URL string only |
| Prewarm collo inventory | version-only (`learning-content-prewarm.service.ts:197-216`) | Không |
| Admin validity | version (G/C) / hash match (E) | Essay: URL string |

Bump `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION` = cách force regen toàn bộ cache sau đổi prompt/multimodal. Không đủ cho “cùng URL, bytes mới”.

### Admin generate chain

1. `assertGeneratable` — không archived  
2. Guide/collo: `getOrGenerate*` + `force`  
3. Essay: `assertEssayDependenciesCurrent` rồi `generateOnDemand`  
4. Response = parse-only admin surface  

Pixel-ground sống trong 3 services, không controller.

---

## Asymmetry hôm nay (Task 1)

```
Guide:     image URL optional → multimodal HTTPS (lenient text-only)
           official host: flattened URL text
           cache: version+parse
Collo:     no image field → prompt text + visualType từ guide
           cache: version
Essay:     image URL required → multimodal HTTPS (throw nếu fail)
           official host: flattened URL text
           cache: sourceHash(URL string + guide + collo)
Grading rewrite: fetch bytes → dataUrl + contentHash (đây là target pattern)
```

Watermark/upload reuse R2 URL (`admin-writing-questions.service.ts:355-358`): pixels đổi, `imageUrl` giữ → guide/collo/essay caches **vẫn current**.

---

## Do not touch

- Public response schemas (guide sections / collo groups / sample sections) trừ version string bump.
- Admin PATCH contracts (`admin-question-learning-content-contracts.ts` strict bodies).
- Student web renderers (`writing-guide-panel`, collocation panel, sample essay view) trừ copy lỗi visual.
- Grading chấm bài / prompt builder grading — reuse identity, không trộn learning runtime.
- Importer `contentHash` semantics (dedupe crawl) trừ khi owner quyết định stamp visual bytes lên question doc.
- `writing-questions.service.ts` list/detail projection (`imageUrl` public đã có).
- Crawler / R2 enrich / remove-watermark pipeline — chỉ hook invalidate *sau* nếu pixel-hash được persist trên doc.

---

## Recommended modify set (khi implement, không làm trong scout)

1. Shared resolve: inject `resolveQuestionVisualContentIdentity` vào 3 services (hoặc helper `learning-content-visual.ts` trong `writing-questions/`).
2. Collocation: thêm `imageUrl` vào doc type + multimodal user message (hoặc dataUrl); bump `COLLOCATION_PROMPT_VERSION`.
3. Guide + essay: gửi `dataUrl` như rewrite nếu host vision; giữ flatten official (hoặc fail-closed Task 1 trên official).
4. Freshness: essay `createSampleSourceHash` + `imageContentHash`; cân persist hash trên guide/collo cache hoặc bump + stamp field. Persist CAS pin hash không chỉ URL.
5. Watermark/same-key upload: stamp visual hash hoặc `$unset` 3 surfaces.
6. Tests: copy matrix từ `question-visual-content-identity.test.ts` + guide lenient vs essay hard-require + collo lần đầu có `image_url` + official flatten vẫn documented.

---

## Unresolved Questions

1. Official DeepSeek (`LEARNING_CONTENT_BASE_URL=api.deepseek.com`) có được phép **không** thấy pixels (flatten hiện tại, verified tests), hay phải chuyển learning sang host vision? Quyết định này khóa adapter.
2. Guide Task 1: giữ lenient text-only khi ảnh fail, hay hard-require như essay (`sample-essay-framework.service.ts:216`)?
3. Collocation: gửi ảnh trực tiếp, hay chỉ tin `visualType` từ guide (guide đã image-grounded)? Gửi ảnh = token + policy; không gửi = phụ thuộc guide freshness.
4. Visual identity: fetch mỗi lần generate (như grading), hay persist `visualContentHash` trên `writing_questions` lúc upload/watermark để read-path khỏi fetch?
5. Same-URL new-bytes (R2 overwrite): invalidate 3 caches ngay, hay chỉ essay hash? Guide/collo version-only sẽ **stale-serve** nếu không bump/stamp.
6. Prewarm Task 1 trên official host: inventory `success/cached` hôm nay không phân biệt “sinh khi không thấy ảnh”. Có cần fail `Missing visual pixels`?

---

Status: DONE  
Summary: Inventory xong. Guide/essay đã multimodal-URL nhưng official flatten mất pixels; collo text-only; không ai hash bytes. Reuse `question-visual-content-identity` + policy + version bumps. Web gần như không đụng.  
Concerns/Blockers: Q1 host vision vs flatten là fork thiết kế; chưa có plan file riêng cho pixel-ground.
