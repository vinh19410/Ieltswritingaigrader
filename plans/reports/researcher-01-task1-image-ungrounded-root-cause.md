# Researcher: Task 1 learning surfaces ungrounded vs question image

**Date:** 2026-08-18
**Question:** `6a156b2648e1713b2ca370c6` (map, archaeological findings 2004/2014)
**Scope:** prove why writing guide / collocations / sample essay can be unrelated to the question image. Read-only. No impl.
**Live evidence:** cited as given; not re-fetched.

---

## Verdict (ranked)

| Rank | Root cause | Surfaces | Why this Q matches |
|---|---|---|---|
| **1** | Official DeepSeek flatten: `image_url` → URL string. Model never sees pixels. | Essay 08-18 chắc. Guide/colloc nếu regen sau lock 08-17. | Essay `generatedAt=2026-08-18T04:53:04.243Z` sau v0.0.48 / Flash. Invent thêm visitor centre, car park, river, trench, northern wall — không có trên ảnh, cũng không có trong prompt. |
| **2** | Collocation **by design** text-only. Prompt nhét generic map register. | Collocations always. | Live phrases = đúng ví dụ prompt (`was converted into`, `relocated`). 0 stadium/toilet/palace/temple. |
| **3** | `visualType=map` classify từ `question.type` + chữ "maps" trong prompt. Validator chỉ check enum. | Guide. | type=map + prompt "maps … 2004 and 2014" đủ để chọn `map`. Không cần pixel. |
| **4** | Guide prompt + parser **không** transcribe label ảnh. Word-cap ép ngôn ngữ generic. Cambridge map prior (warehouse/kiln/excavation/road). | Guide (cache 08-16, luna-era). | Live guide bịa "nhà kho và lò nung", "khu vực khai quật", "mở rộng hệ thống đường". Ảnh thật: trees, mountains, ancient houses, temple, sea, stadium, toilet, palace. |
| **5** | Essay **anchor** guide + colloc. Hard limit cấm bịa **số**, không cấm bịa **feature**. Cache stamp không encode model/pixels. | Essay cascade. | Guide warehouse/kiln → essay copy. Colloc generic → weave ≥3 verbatim. `GUIDE_SCHEMA_VERSION` không bump 08-17 → public GET serve cache cũ. |

**Không phải bug host ảnh.** Essay Task 1 hard-require image hợp lệ (`sample-essay-framework.service.ts:215-216`). Essay tồn tại + `imageUrl=https://cms.writebuddy.io.vn/...` → allowlist pass. Image **được attach rồi bị flatten** trên official host — không phải bị reject.

---

## Live evidence (đã verify, không re-fetch)

| Item | Value |
|---|---|
| GET `/writing-questions/6a156b2648e1713b2ca370c6` | type=`map`. Prompt: archaeological findings 2004/2014. `imageUrl=https://cms.writebuddy.io.vn/writing-questions/f82a2431-f5a4-48c7-9fae-44260d98cb0d.png` |
| Import origin | `apps/api/local-export.json:82-87` — cùng asset `f82a2431-…`, prompt không tên feature, type=`map`, URL cũ `cms.youpass.vn/assets/…` |
| Pixels (vision) | 2004: trees, mountains, 2 ancient houses, ancient temple, sea. 2014: +ancient stadium, +ancient toilet, +more houses, +ancient palace; temple+sea remain; trees fewer. **Không** warehouse/kiln/visitor centre/car park/river/excavation trench. |
| Live guide | Bịa "nhà kho và lò nung", "khu vực khai quật", "mở rộng hệ thống đường". |
| Live essay | Bịa warehouse, kiln, storage shed, visitor centre, car park, river, main road, northern wall, trench. |
| Live colloc | Generic map register (`was converted into`, `relocated`). 0 tên feature thật. |
| Prewarm 2026-08-16 20:50 | Guide `success`/`generated`/`48ms` (`plans/reports/prewarm-learning-content-20260816-205049.json:4548-4555`). 48ms = cache hit (hàng xóm 19–47s). Label `generated` là mislabel: snapshot load lúc start stale, `getOrGenerateGuide` re-read hit cache. Colloc + essay phase **không chạy** — sweep abort quota (`:5`, totals colloc/essay = 0). |
| Essay `generatedAt` | 2026-08-18T04:53:04.243Z — lazy sau Flash cutover. |

---

## Exact generation path — official DeepSeek host

Host check: `isOfficialDeepSeekHost` = hostname `api.deepseek.com` (`learning-content-openai-runtime.ts:14-21`).

Runtime 3 surface:

```
LEARNING_CONTENT_MODEL || 'deepseek-v4-flash'
LEARNING_CONTENT_BASE_URL || OPENAI_BASE_URL
official host → LEARNING_CONTENT_API_KEY bắt buộc
```

`learning-content-openai-runtime.ts:34-50`. Default model `deepseek-v4-flash` (`:1`). Không đọc `OPENAI_MODEL`.

Adapter official (`learning-content-completion-params.ts:49-66`):

1. `flattenMessages` — mọi `content` array → 1 string.
2. `image_url` part → `serializeUntrustedWritingData('image-url', url)` — **chỉ URL**, 0 pixel (`:33-35`).
3. `max_tokens` (không `max_completion_tokens`).
4. `thinking: { type: 'disabled' }`.
5. `response_format: { type: 'json_object' }`.

Custom gateway **giữ** `image_url` (`:68-73`). Test lock: `learning-content-completion-params.test.ts:27-51`, `writing-guide.service.test.ts:553-575`, `sample-essay-framework.service.test.ts:175-220`.

Official DeepSeek Chat Completions: user `content` = **string only**. Không `image_url` ([create-chat-completion](https://api-docs.deepseek.com/api/create-chat-completion), fetch 2026-08-18). Responses API: `input_image` "replaced with a placeholder text" ([responses_api](https://api-docs.deepseek.com/guides/responses_api)). Researcher-01 08-17: vision không ([researcher-01-deepseek-v4-flash-api.md](../260817-2058-learning-content-deepseek-v4-flash/reports/researcher-01-deepseek-v4-flash-api.md) §4). 3 nguồn độc lập.

### Guide

```
GET /writing-questions/:id/writing-guide
  → WritingGuideService.getOrGenerateGuide
    → cache hit nếu version==GUIDE_SCHEMA_VERSION && isCachedWritingGuideCurrent
    → miss: generateAndPersistGuideUncached
      → validateGuideImage (lenient: fail → undefined, vẫn gen text-only)
      → buildWritingGuideMessages (± image_url part)
      → buildLearningContentCompletionParams  ★ official flatten
      → runValidatedWritingGeneration (1 repair)
      → parseGeneratedWritingGuide (JSON + VI script + zod + 4-section parity)
      → $set writingGuide { sections, generatedAt, version: GUIDE_SCHEMA_VERSION }
```

Cites: controller `writing-questions.controller.ts:54-57`; cache `writing-guide.service.ts:103-116,246-251`; image lenient `:306-309,386-394`; messages `writing-guide-prompt-builder.ts:36-54`; persist `:370-373`.

Prompt bảo "Classify from the question text and the attached image (when present)" (`writing-guide-task1-system-prompt.ts:35`) — sau flatten "image" = URL string trong `<untrusted-image-url>`.

### Collocations

```
GET /writing-questions/:id/collocations
  → CollocationService.getOrGenerateSuggestions
    → cache hit nếu version==COLLOCATION_PROMPT_VERSION && groups parse
    → miss: generateWithAI
      → buildPrompt: prompt text + type + buildTask1TypeGuidance
      → KHÔNG image, KHÔNG multimodal
      → buildLearningContentCompletionParams (string user, max 6000)
      → 1 retry nếu content rỗng
      → JSON.parse + parseCollocationGroups
```

Cites: controller `:70-73`; cache `collocation.service.ts:85-97`; `buildPrompt` `:291-304` — chỉ `question.prompt` + `question.type`; `buildTask1TypeGuidance` `:328-338` đọc `visualType` từ guide, fallback `normalizeWritingQuestionType(question.type)`. Map branch **inject ví dụ**: `"was converted into", "relocated"` (`:333`). Design lock 2026-08-15: "Collocation gen giữ text-only (KHÔNG thêm image)" (`plans/260815-2142-…/plan.md:47`).

### Essay

```
GET /writing-questions/:id/sample-essay
  → SampleEssayService.getOrGenerateSampleEssay
    → currentEntry(IELTS_WRITING_FRAMEWORK_VERSION) via sourceHash + parse
    → miss: SampleEssayFrameworkService.generateOnDemand
      → Promise.allSettled(guide, colloc)  — guide fail throw; colloc fail → essay không anchor vocab
      → re-read doc
      → Task 1: validateTask1Image HARD — missing/invalid throw
      → buildSampleEssayMessages(question, imageUrl, [], anchors)
      → createGradingOpenAiClient (120s) + buildLearningContentCompletionParams  ★ official flatten
      → validate: structure + overview no-figures + ≥3 verbatim colloc nếu list có
      → CAS persist sampleEssayFrameworks[version]
```

Cites: `sample-essay.service.ts:26-41`; deps `sample-essay-framework.service.ts:184-218`; hard image `:215-216,340-348`; client `:60-63` + `grading-openai-runtime.ts:34-40`; messages `sample-essay-prompt-builder.ts:17-65`; validate `:245-252`; hash `sample-source-identity.ts:32-42` (hash **URL**, không pixels).

Anchor rules Task 1 (`sample-essay-prompt-builder.ts:78-80`): follow guide `overviewHint` / `dataGrouping` / `comparisonFocus`. Vocab (`:85-86`): ≥4 colloc verbatim. Hard limit (`:28`): "Never invent percentages, years, or quantities" — **không** "never invent features". Rubric (`ielts-writing-framework.ts:26`): "never invent **numbers** not present in the source". `:27` "Text in the attached image is source data" — vô nghĩa sau flatten.

---

## Vì sao `visualType=map` đúng mà feature vẫn bịa

1. **Type field đủ.** `question.type="map"` serialize vào user message (`writing-guide-prompt-builder.ts:36-38`). `normalizeWritingQuestionType` + `includes('map')` chọn map rules (`ielts-writing-framework.ts:36-40`).
2. **Prompt chữ "maps".** `local-export.json:83` — "The following maps show… 2004 and 2014". 2 mốc thời gian + "maps" → family `map`, không `no-change` / `changes-over-time` (chart) / `process`.
3. **Enum 4 giá trị.** `task1VisualTypeSchema` (`writing-question-contracts.ts:140`). `map` là family không gian duy nhất.
4. **Parser không đọc nội dung hint.** `hasTask1Framework` chỉ check 4 kind + title Body 1/2 (`writing-guide-model-output.ts:128-138`). `visualType` hợp lệ qua zod. `overviewHint` chỉ `.min(1)` (`writing-question-contracts.ts:158-162`). 0 check "hint có tên feature trên ảnh".
5. **Map guidance generic.** `writing-guide-task1-system-prompt.ts:42`: "what appeared, disappeared, or was converted **without measurements**". Word-cap overviewHint ≤30 từ (`:33`). Không lệnh "transcribe every label".
6. **Essay validator cũng mù feature.** `parseGeneratedSampleEssay` = JSON + section ids + `validateWritingStructure` (câu/word/figure lint). Grep `invent|feature|visual` trong `ielts-writing-structure-validator.ts` = **0**.

Hệ quả: model chọn đúng `visualType=map` từ metadata, rồi điền feature từ prior Cambridge (warehouse, kiln, visitor centre, car park, river) vì **không có pixels + prompt không tên feature**.

---

## Cache / version

| Stamp | Value | Gate | Bump 08-17 Flash? |
|---|---|---|---|
| `GUIDE_SCHEMA_VERSION` | `2026-08-16-v1` (`writing-question-contracts.ts:62`) | version + parse-on-read | **Không** — lock #5 |
| `COLLOCATION_PROMPT_VERSION` | `2026-08-15-v1` (`collocation.service.ts:29`) | version + groups parse | **Không** |
| `IELTS_WRITING_FRAMEWORK_VERSION` | `2026-08-16-v1` (`ielts-writing-framework.ts:3`) | key + sourceHash + parse | **Không** |

Lock #5 (`plans/260817-2058-…/plan.md:46`): "Không bump … Cache luna serve đến force/prewarm." Docs lặp: `docs/system-architecture.md:320`, `docs/deployment-guide.md:157-158`.

Hệ quả cho Q này:

- Guide 08-16 (luna-era, `2026-08-16-v1`) **vẫn current** 08-18. Public GET không regen. 48ms prewarm = hit.
- Colloc `2026-08-15-v1` serve mãi nếu parse được. Không image trong hash/version.
- Essay 08-18 hash = prompt+type+imageUrl+guide digest+colloc digest. Guide bịa → essay neo bịa. Đổi model **không** đổi hash.
- Force/prewarm miss mới gọi Flash. Official host → flatten. Regen **không** tự grounded hơn cache luna trừ khi custom gateway giữ `image_url`.

Prewarm 08-16 20:50 abort trước colloc/essay (`prewarm-learning-content-20260816-205049.json:5,17-34`). Essay 08-18 = first paid gen sau cutover.

---

## User-decision conflict — KHÔNG silent reverse

Lock 2026-08-17 **đã chốt, user-confirmed**:

> **#4** Cả 3 surface Flash, kể cả Task 1 essay. Official DeepSeek = text-only chart (prompt + type + URL). **Do not:** cắt Task 1 về luna. Gửi `image_url` lên official DeepSeek.
> (`plans/260817-2058-…/plan.md:45`)

Red-team 08-17 finding 6 + 16: hybrid Task 1 vision = **scope cut, rejected**. Open questions plan: "Task 1 essay trên official DeepSeek chỉ thấy text đề, không pixel. Chấp nhận theo scope user."

RC1 **là hệ quả đã lock**, không phải regression lạ. Sửa "gửi lại `image_url` lên `api.deepseek.com`" = reverse lock #4. Official schema reject / 422.

Escape hatch **đã có trong lock #3** (không đụng #4): custom gateway giữ `image_url`; official host vẫn text-only.

---

## Trade-off — remediation ranked

| Rank | Option | Grounding | Complexity | Cost | Reverse lock #4? | Fit |
|---|---|---|---|---|---|---|
| **1 — pick** | Giữ Flash. `LEARNING_CONTENT_BASE_URL` = custom vision gateway (lock #3 path). Official host vẫn flatten. Force-regen 3 surface Q này + map Task 1. | Cao (pixels tới model) | Thấp (env + force) | 1 lần regen | Không | Stack đã có adapter 2 nhánh |
| 2 | Giữ official DeepSeek. Caption/OCR bằng `OPENAI_MODEL_TASK1` (vision grading) → text feature list → Flash 3 surface. Bump 3 version. | Trung-cao | Trung (thêm 1 call/Q) | +1 vision call / Q | Không | Tách grading vision vs learning Flash — đúng isolation |
| 3 | Hybrid: Task 1 essay (và có thể guide) ở lại luna. | Cao essay | Thấp code / phá isolation | luna đắt | **Có — reverse #4** | Cần user re-lock |
| 4 | Chỉ sửa prompt "đừng bịa feature" + bump version. Vẫn text-only. | Thấp — model không có pixels để đối chiếu | Rất thấp | 1 regen | Không | Không sửa Q này (prompt không tên feature) |
| 5 | Gửi `image_url` lên `api.deepseek.com` | 0 — API không vision | 0 | 422 | **Có** | Reject |

### Adoption / risk

| Option | Maturity | Break risk | Abandon |
|---|---|---|---|
| 1 custom gateway | Đã ship + test (`completion-params.test.ts:71-84`) | Phụ thuộc wokushop list Flash + vision | Gateway 503 (prewarm 08-16 luna 503) |
| 2 caption step | Grading đã multimodal | Thêm surface, 2 model/Q | Thấp — luna đã prod Task 1 grade |
| 3 hybrid | Rejected 08-17 | Isolation drift | — |
| 4 prompt-only | — | Cache churn không chất lượng | — |

---

## Architectural fit

Hiện tại 3 surface **cố ý** tách khỏi grading (`LEARNING_CONTENT_*` ≠ `OPENAI_MODEL`). Task 1 grading **có** vision (`OPENAI_MODEL_TASK1`, `docs/system-architecture.md:321`). Learning surfaces **không**.

Colloc text-only = lock 08-15, không phải quên. Guide image lenient + essay image hard = đúng code, nhưng official adapter **hủy** phần multimodal trước wire.

Q này là map 2 năm, prompt 0 label — worst case cho text-only. Chart có số trong đề thì text-only đỡ hơn. Map/process **phải** đọc ảnh.

---

## Recommendation

**#1:** đừng reverse lock #4. Dùng lock #3: trỏ learning sang custom vision gateway, giữ `deepseek-v4-flash`, force-regen map Task 1 (ít nhất Q `6a156b2648e1713b2ca370c6`). Official `api.deepseek.com` vẫn flatten.

**#2 nếu bắt buộc official DeepSeek:** caption vision (grading model) → feature list text → Flash. Bump `GUIDE_SCHEMA_VERSION` + `COLLOCATION_PROMPT_VERSION` + `IELTS_WRITING_FRAMEWORK_VERSION` (lần này mới có lý do bump — lock #5 cấm bump *vì đổi model*, không cấm bump *vì thêm grounding artifact*).

**Không làm:** prompt-only "don't invent"; gửi `image_url` official; silent hybrid luna.

User phải chọn #1 vs #2 vs re-open #4. Không tự đảo.

---

## Limitations

- Không đọc prod `.env` (privacy). Không biết live `LEARNING_CONTENT_BASE_URL` official hay gateway. Path trên **giả định official** như task yêu cầu.
- Không dump live guide/essay JSON — dựa live evidence đã thu.
- Không chứng minh guide 08-16 luna có/không nhận pixels. Allowlist lúc đó có thể youpass (default) hoặc writebuddy (R2). Dù có pixels, RC4 vẫn đứng (prompt/validator không ground feature).
- Không so sánh toàn bộ map bank — 1 Q làm case.
- Không đo tần suất bịa trên chart vs map.

---

## Unresolved questions

1. Prod `LEARNING_CONTENT_BASE_URL` hiện là `api.deepseek.com` hay custom gateway?
2. Guide `writingGuide.generatedAt` chính xác? (prewarm 48ms chỉ chứng minh cache trước 13:50 UTC 08-16)
3. Colloc `generatedAt` — lazy lúc nào? Trước/sau Flash?
4. User giữ lock #4 (official = text-only) hay reopen hybrid / custom-gateway vision?
5. Có OCR/caption step riêng có tính "vẫn 3 surface Flash" không, hay bị coi là surface thứ 4?

---

Status: DONE
Summary: 3 surface ungrounded vì official DeepSeek flatten + colloc text-only by design + visualType classify từ type field + cache stamp không encode pixels. Essay 08-18 chắc chắn không thấy ảnh. Lock #4 là user-decision — không silent reverse.
Concerns/Blockers: prod host chưa verify (không đọc secret).
