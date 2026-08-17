# Researcher-02 — Learning-content model routing + cache

Date: 2026-08-17  
Scope: writing guide / collocations / sample essay only. Không grading, rewrite, file extract, onboarding.  
Docs impact: none (research only)  
Verdict: 3 surface cùng đọc `OPENAI_MODEL` (default code `gpt-4o-mini`; prod `.env.example` = `gpt-5.6-luna`). Grading cũng đọc `OPENAI_MODEL` — **không flip global**. Cache **không** gắn model; swap model không tự invalidate.

**Khuyến nghị #1:** helper nhỏ `resolveLearningContentRuntime` + env `LEARNING_CONTENT_MODEL` default `deepseek-v4-flash`. Reuse `OPENAI_BASE_URL`/`OPENAI_API_KEY`. Optional `LEARNING_CONTENT_BASE_URL`/`LEARNING_CONTENT_API_KEY` chỉ khi gateway hiện tại không host DeepSeek. Không bump version constants trong PR routing.

---

## 1. Model env hiện tại (verified)

Không có `LEARNING_CONTENT_*`. ConfigModule global, không Joi schema — env đọc trực tiếp.

| Env | Ai đọc | Default khi unset | Ghi chú |
|---|---|---|---|
| `OPENAI_API_KEY` | 3 learning + grading + rewrite + extract + onboarding + watermark | **required** — constructor throw | Shared |
| `OPENAI_BASE_URL` | cùng nhóm | `undefined` → SDK default OpenAI | Shared; 1 client/provider |
| `OPENAI_MODEL` | 3 learning **và** grading Task 2 / rewrite / extract / onboarding | `'gpt-4o-mini'` | Prod doc = `gpt-5.6-luna` |
| `OPENAI_MODEL_TASK1` | **chỉ** `resolveModelForTask` (grading Task 1) | fallback `OPENAI_MODEL` | Learning content **không** đọc |

### Per service (constructor)

```
WritingGuideService     :83  this.model = config.get('OPENAI_MODEL', 'gpt-4o-mini')
                         :84  new OpenAI({ apiKey, baseURL })          // SDK timeout/retry mặc định
CollocationService      :62  this.model = config.get('OPENAI_MODEL', 'gpt-4o-mini')
                         :63  new OpenAI({ apiKey, baseURL })
SampleEssayFramework    :55  this.model = config.get('OPENAI_MODEL', 'gpt-4o-mini')
                         :56  createGradingOpenAiClient({ apiKey, baseURL })  // 120s, maxRetries=1
```

Token budget (comment giả định `OPENAI_MODEL` = reasoning `gpt-5.6-luna`):

| Surface | `max_completion_tokens` | File |
|---|---|---|
| Guide | 12000 | `writing-guide.service.ts:33,320` |
| Collocation | 6000 | `collocation.service.ts:232` |
| Sample essay | 8000 | `sample-essay-framework.service.ts:25,234` |

Cả 3: `response_format: { type: 'json_object' }`. Guide + Task 1 sample gửi `image_url`. Collocation text-only.

### Docs / ops

- `apps/api/.env.example:10-18` — `OPENAI_MODEL=gpt-5.6-luna`; `OPENAI_MODEL_TASK1` comment-only. Không learning-content model.
- `docs/deployment-guide.md:109` — VPS example chỉ `OPENAI_API_KEY`. Không list `OPENAI_MODEL` / `OPENAI_BASE_URL`.
- `docs/docker-hub-vps-deploy-runbook.md:120` — tương tự, chỉ key.
- `docs/system-architecture.md:318` — Task 1 grading = `OPENAI_MODEL_TASK1`; Task 2 = `OPENAI_MODEL`; **cùng** `OPENAI_BASE_URL`/`OPENAI_API_KEY` nên không trỏ Task 1 sang provider khác chỉ bằng model name.
- `deploy/vps-docker-compose.yml:7-8` — `env_file: .env`. Thêm env = ops `/opt/writebuddy/.env`, không cần đổi compose.
- GitHub workflows: không hardcode `OPENAI_MODEL`.

**Code default ≠ prod default.** Unset → `gpt-4o-mini`. Prod `.env.example` set `gpt-5.6-luna` nên 3 surface đang chạy luna khi env đó có mặt.

---

## 2. Grading cũng dùng `OPENAI_MODEL` — không flip global

Verified `grading-openai-runtime.ts:26-31`:

```
shared = OPENAI_MODEL.trim() || 'gpt-4o-mini'
task1  = OPENAI_MODEL_TASK1.trim() || shared
task2  = shared luôn
```

`grading.service.ts:100` gọi `resolveModelForTask` mỗi request. Cùng env còn dùng:

- `grading-rewrite.service.ts:44`
- `file-extraction.service.ts:44`
- `onboarding.service.ts:28`
- eval harness fallback `parse-grading-eval-args.ts:77`

**Hệ quả:** đổi `OPENAI_MODEL` trên VPS = đổi grading + rewrite + extract + onboarding + 3 learning surface. Isolation **phải** là env mới, không reuse `OPENAI_MODEL`.

Precedent đã có: `OPENAI_MODEL_TASK1` isolate Task 1 grading mà không đụng Task 2 (`grading-openai-runtime.test.ts:27-62`). Learning content cần pattern tương tự, **nhưng không fallback về `OPENAI_MODEL`** — fallback đó chính là coupling hiện tại.

---

## 3. Cache + version constants

| Constant | Value | Owner | Persist field | Hit predicate |
|---|---|---|---|---|
| `GUIDE_SCHEMA_VERSION` | `2026-08-16-v1` | `packages/contracts/src/writing-question-contracts.ts:62` | `writingGuide.version` | stamp match **và** `isCachedWritingGuideCurrent` parse |
| `COLLOCATION_PROMPT_VERSION` | `2026-08-15-v1` | `collocation.service.ts:24` (không nằm contracts) | `collocationSuggestions.version` | stamp match **và** groups parse |
| `IELTS_WRITING_FRAMEWORK_VERSION` | `2026-08-16-v1` | `ielts-writing-framework.ts:3` | map key `sampleEssayFrameworks[version]` | entry tồn tại + `sourceHash` match + sections parse |

`COLLOCATION_PROMPT_VERSION` **không** export từ `@writebuddy/contracts`. User brief nói "packages/contracts for … COLLOCATION version" — sai vị trí; chỉ guide version ở contracts.

### Source hash essay — **không có model**

`sample-source-identity.ts:32-42` hash: `task`, `type`, `prompt`, `imageUrl`, digest(`writingGuide`), digest(`collocationSuggestions`). Không model, không `GUIDE_SCHEMA_VERSION` string (chỉ bytes cache).

Cache shape không lưu model:

- guide: `{ sections, generatedAt, version }`
- colloc: `{ groups, generatedAt, version }`
- essay: `{ sourceHash, sections, generatedAt }` keyed by framework version

### Model swap có cần bump version không?

**Không bắt buộc. Không tự invalidate.**

| Hành động sau đổi model | Guide | Colloc | Essay |
|---|---|---|---|
| Đổi env, không bump, không force | Serve cache cũ (luna) | Serve cache cũ | Serve cache cũ |
| Prewarm `--apply` | Skip nếu stamp+parse current | Skip nếu stamp+parse | Skip nếu hash+parse |
| Admin generate **không** `force` | Hit cache | Hit cache | Hit cache |
| Admin `?force=true` | Regen bằng model mới | Regen | Regen |
| Bump version constant | Lazy regen mọi miss | Lazy regen | Essay key mới; old key giữ (rollback-friendly) |
| Sửa guide/colloc cache | — | — | `sourceHash` đổi → essay miss |

Bump version = "prompt/schema đổi" (comment tại `writing-question-contracts.ts:53-60`, `collocation.service.ts:19-23`). Nhét model vào version = mọi tweak model đốt fleet regen + mất ý nghĩa rollback essay (old version key vẫn luna, new key DeepSeek — OK cho essay; guide/colloc chỉ 1 stamp, bump = mất stamp cũ).

**KISS:** PR routing **không** bump 3 constants. Cache luna tiếp tục serve. Operator muốn nội dung mới: `force=true` từng câu, hoặc `$unset` + `prewarm:learning-content --apply`. Chỉ bump khi chấp nhận lazy regen toàn bộ + muốn public GET tự trả DeepSeek.

---

## 4. Call graph — prewarm / admin inherit model?

**Có. Tự động. Không override.**

`WritingSurfaceGenerationOptions` (`writing-surface-generation-options.ts:10-23`) chỉ: `allowUnpublished`, `force`, `operatorUserId`. Không có `model`.

```
Public GET
  /writing-questions/:id/writing-guide     → WritingGuideService.getOrGenerateGuide
  /writing-questions/:id/collocations      → CollocationService.getOrGenerateSuggestions
  /writing-questions/:id/sample-essay      → SampleEssayService → FrameworkService.generateOnDemand
       ↓
Admin POST
  /admin/questions/:id/generate-writing-guide      controller.ts:322  same service + force/allowUnpublished
  /admin/questions/:id/generate-collocations       :348
  /admin/questions/:id/generate-sample-essay       :375  generateOnDemand(IELTS_WRITING_FRAMEWORK_VERSION)
       ↓
Prewarm
  prewarm-learning-content     → LearningContentPrewarmService
      writing-guide phase      → getOrGenerateGuide          :166
      collocations phase       → collocationService.prewarmQuestion :172
      sample-essay phase       → frameworkService.prewarmQuestion   :178
  prewarm-writing-guide        → WritingGuideService.prewarmGuides
  prewarm-sample-essay-framework → SampleEssayFrameworkService.prewarmFramework
```

Admin GET/PATCH learning content (`AdminQuestionLearningContentService`) = **0 AI call**. Không dính model.

Essay generate luôn kéo guide+colloc deps (`sample-essay-framework.service.ts:193-196`) — 3 surface cùng `this.model` của từng service. Sau isolation, 3 service cùng helper → cùng `LEARNING_CONTENT_MODEL`.

---

## 5. Tests assert `OPENAI_MODEL` cho 3 service?

**Gần như không.**

| File | Hành vi | Assert model name? |
|---|---|---|
| `writing-guide.service.test.ts:67,365,…` | `get: () => 'test-value'` — mọi key = `'test-value'` | Không. `this.model` thành `'test-value'`. Không check `requests[0].model` |
| `collocation.service.test.ts:54` | `get: (_k, fallback?) => fallback ?? 'test-value'` | Không. Model = default `'gpt-4o-mini'`. Không check request.model |
| `sample-essay-framework.service.test.ts:148` | **1 chỗ** `key === 'OPENAI_MODEL' ? 'test-model'` | Chỉ constructor stub. Test check `image_url` + persist path, **không** `assert.equal(request.model, 'test-model')` |
| Cùng file `:188,224,…` | fallback mock, không nhánh `OPENAI_MODEL` | Không |
| `learning-content-prewarm.service.test.ts` | stub services, không ConfigService OpenAI | Không |
| `admin-writing-questions.generate.test.ts` | stub generators | Không |
| `grading-openai-runtime.test.ts` | assert `OPENAI_MODEL` / `OPENAI_MODEL_TASK1` | **Grading only** — ngoài scope, không đổi |

Đổi key `OPENAI_MODEL` → `LEARNING_CONTENT_MODEL` **không gãy** guide/colloc tests (chúng không đọc key). Sample-essay test dòng 148 **phải** đổi nhánh key, nếu không `this.model` rơi về default mới (`deepseek-v4-flash`) — vẫn pass vì không assert model string.

**Phải thêm:** unit test helper (mirror `grading-openai-runtime.test.ts`) + 1 assert `create()` nhận model đã resolve.

---

## 6. DeepSeek-v4-flash fit (ngoài repo)

Nguồn: [DeepSeek first call](https://api-docs.deepseek.com/quick_start/pricing) (trang pricing redirect về first-call), [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion), [JSON Output](https://api-docs.deepseek.com/guides/json_mode), [Thinking](https://api-docs.deepseek.com/guides/thinking_mode), [Rate limit](https://api-docs.deepseek.com/quick_start/rate_limit). Official docs, 2026-08.

| Claim | Evidence | Credibility |
|---|---|---|
| Model id `deepseek-v4-flash` tồn tại | Official first-call table; alias Flash-0731 | High |
| OpenAI-compat `base_url=https://api.deepseek.com` | Same | High |
| `response_format.json_object` | JSON guide + chat schema | High — match 3 surface |
| Thinking **default on**, effort `high` | Thinking guide | High — token/latency giống reasoning |
| User message schema = **string**, không `image_url` | Chat Completions body | High trên official API. `/guides/vision` + `/guides/images` redirect về first-call — **không có vision docs** |
| Concurrency flash 2500 | Rate-limit page | High, chỉ khi gọi official DeepSeek |

**Rủi ro Task 1 sample:** `sample-essay-framework.service.ts:212` throw `'Missing or invalid Task 1 visual'`. Prompt gửi `image_url` (`sample-essay-prompt-builder.ts:61-62`). Official DeepSeek không document vision → Task 1 essay có thể 400/ignore ảnh. Guide thì lenient (`writing-guide.service.ts:306-310` text-only fallback). Colloc không cần ảnh.

`MODEL_PRICING` (`model-pricing.ts:3-8`) không có DeepSeek → `computeCost` = 0. Admin usage $ underestimate, không chặn generate.

Official API dùng `max_tokens`; code gửi `max_completion_tokens`. Wokushop/OpenAI-compat có thể map; official DeepSeek có thể ignore. Chưa verify live.

---

## 7. Trade-off matrix

| Option | Isolate grading | Ops surface | Task 1 vision | Cost dashboard | Complexity | Cache | Adoption |
|---|---|---|---|---|---|---|---|
| **A. `LEARNING_CONTENT_MODEL` + reuse OPENAI key/url** | Yes | 1 env | Phụ thuộc gateway hiện tại (wokushop đã multimodal) | $0 cho model lạ | Thấp | Không đổi | Thấp nếu gateway list model |
| **B. A + optional `LEARNING_CONTENT_BASE_URL`/`API_KEY`** | Yes | 1–3 env | Official DeepSeek = vision **unverified** | $0 | Thấp+ | Không đổi | Trung bình — 2 provider |
| **C. 3 env riêng GUIDE/COLLOC/ESSAY** | Yes | 3+ | Same | $0 | Trung | Không đổi | Overkill |
| **D. Flip `OPENAI_MODEL` global** | **No** | 0 | OK trên luna | OK luna | 0 | Không đổi | **Cấm** — đụng grading |
| **E. New Nest service / provider module** | Yes | 1 | Same | $0 | Cao | Không đổi | Không cần |

---

## 8. Ranked recommendation

### #1 — A rồi B trong cùng 1 helper (chọn)

Một file, không service mới. Mirror `resolveModelForTask` nhưng **không** fallback `OPENAI_MODEL`.

```
LEARNING_CONTENT_MODEL          default deepseek-v4-flash
LEARNING_CONTENT_BASE_URL       optional; else OPENAI_BASE_URL
LEARNING_CONTENT_API_KEY        optional; else OPENAI_API_KEY
```

Resolver:

```
model  = trim(LEARNING_CONTENT_MODEL) || 'deepseek-v4-flash'
apiKey = trim(LEARNING_CONTENT_API_KEY) || OPENAI_API_KEY   // vẫn required
baseURL= trim(LEARNING_CONTENT_BASE_URL) || OPENAI_BASE_URL
```

3 service constructor gọi helper. Sample essay **giữ** `createGradingOpenAiClient` (120s) — chỉ đổi model/key/url input. Guide/colloc giữ `new OpenAI` (KISS, không đụng timeout grading).

**Vì sao #1**

- Đúng constraint: không flip `OPENAI_MODEL`; grading/`OPENAI_MODEL_TASK1` nguyên.
- Precedent in-repo: Task 1 override là env-only (`system-architecture.md:318`).
- Prewarm/admin inherit không sửa.
- Optional key/url = 2 dòng — không invent service. Cần khi official `api.deepseek.com` (key khác). Không set → hành vi = A.
- Default code `deepseek-v4-flash` + `.env.example` ghi rõ. Rollback: `LEARNING_CONTENT_MODEL=gpt-5.6-luna`.

**Ops gate trước prod (giống issue #110):** `GET {OPENAI_BASE_URL}/models` confirm id `deepseek-v4-flash`. Smoke 1 Task 2 guide + 1 Task 1 sample (ảnh). Fail vision → giữ luna cho learning **hoặc** chỉ chuyển colloc+Task2, Task 1 essay ở lại luna (đó là option C thu nhỏ — chỉ làm nếu smoke fail).

**Không làm trong PR routing**

- Bump 3 version constants
- `thinking: {type:'disabled'}` / đổi `max_completion_tokens` (chỉ nếu smoke truncate/empty JSON — DeepSeek JSON guide cảnh báo empty content)
- Pricing row (optional follow-up; unknown = $0 đã đúng contract `computeCost`)
- Đụng `grading-openai-runtime.ts`

### #2 — A only, không optional key/url

Nhỏ hơn 2 dòng. Fail nếu DeepSeek không nằm trên cùng gateway. Chọn nếu đã confirm wokushop list `deepseek-v4-flash`.

### #3 — C / E — loại

3 model env hoặc Nest provider mới không giảm complexity. 3 surface cùng prompt-style JSON, cùng cache.

### #4 — D — cấm

---

## 9. File inventory

| File | Action | Lý do |
|---|---|---|
| `apps/api/src/writing-questions/learning-content-openai-runtime.ts` | **create** | `resolveLearningContentRuntime(config)` + default const |
| `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts` | **create** | model default / override / trim; key/url fallback |
| `apps/api/src/writing-questions/writing-guide.service.ts` | **modify** | constructor dùng helper; comment luna → learning-content model |
| `apps/api/src/writing-questions/collocation.service.ts` | **modify** | same |
| `apps/api/src/writing-questions/sample-essay-framework.service.ts` | **modify** | model+creds từ helper; vẫn `createGradingOpenAiClient` |
| `apps/api/src/writing-questions/sample-essay-framework.service.test.ts` | **modify** | dòng 148: `OPENAI_MODEL` → `LEARNING_CONTENT_MODEL` |
| `apps/api/.env.example` | **modify** | comment `LEARNING_CONTENT_MODEL=deepseek-v4-flash` + optional url/key |
| `docs/deployment-guide.md` | **modify** (khi implement) | env section: learning ≠ grading |
| `docs/system-architecture.md` | **modify** (khi implement) | 1 câu: 3 surface dùng `LEARNING_CONTENT_MODEL` |
| `docs/docker-hub-vps-deploy-runbook.md` | **modify** (optional) | runtime key list |
| `/opt/writebuddy/.env` | **ops, không repo** | set model sau `/v1/models` gate |
| `apps/api/src/ai-usage-log/model-pricing.ts` | skip v1 | unknown model → cost 0 đã đúng |
| `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION` | **không đụng** | model ≠ schema |
| `grading-openai-runtime.ts` / `grading.service.ts` / rewrite / extract / onboarding | **không đụng** | scope |
| prewarm + admin generate + public GET | **không đụng** | inherit `this.model` |
| `writing-guide.service.test.ts` / `collocation.service.test.ts` | optional | thêm assert `request.model` nếu muốn lock |

Không tạo Nest service/module mới. `WritingQuestionsModule` không đổi.

---

## 10. Architectural fit

Stack: Nest + `openai` SDK + ConfigService + custom `OPENAI_BASE_URL` (OpenAI-compat gateway). Pattern isolate-by-env đã ship (`OPENAI_MODEL_TASK1`). Learning content đã tách service; thiếu mỗi resolver.

Team skill: copy 15 dòng từ `resolveModelForTask`. Không abstraction mới ngoài 1 function.

Constraint user: "dedicated env default deepseek-v4-flash; optional riêng baseURL/key vs reuse OPENAI_BASE_URL" → khớp #1.

KISS/DRY: 1 helper, 3 call sites, 0 version bump, 0 prewarm/admin wiring.

---

## 11. Adoption risk

| Risk | Mức | Mitigation |
|---|---|---|
| Gateway không list `deepseek-v4-flash` | High | `/v1/models` trước set prod; rollback env |
| Official DeepSeek không vision → Task 1 sample 503 | High nếu dùng `api.deepseek.com` | Smoke Task 1 có ảnh; reuse wokushop nếu nó multimodal |
| Thinking default on → truncate JSON / đắt | Medium | Giữ token headroom hiện tại; nếu `finish_reason=length` mới disable thinking |
| `max_completion_tokens` ignore trên official API | Medium | Smoke; chỉ đổi param nếu empty/truncate |
| Cache lẫn luna + DeepSeek | Low (đúng thiết kế) | Force/prewarm khi muốn đồng nhất |
| Usage $ = 0 cho DeepSeek | Low | Pricing follow-up |
| Breaking-change history DeepSeek | Low-med | Alias `deepseek-v4-flash` ổn định per official note |

Maturity: official current model (Flash-0731). Community lớn. Abandonment thấp hơn luna-trên-gateway-lạ. Community WriteBuddy: 0 reference `deepseek` trong repo.

---

## 12. Limitations

- Không gọi live `/v1/models` trên gateway prod/dev (tránh đụng secret). Chưa confirm wokushop host `deepseek-v4-flash`.
- Không đo JSON-valid rate DeepSeek vs luna trên guide/essay schema.
- Không cover rewrite/extract/onboarding (đúng scope).
- DeepSeek pricing page redirect — không ghi USD/1M.
- Vision: kết luận "không document" ≠ "không support trên mọi gateway".

---

## Unresolved questions

1. Wokushop (hoặc `OPENAI_BASE_URL` prod) có list `deepseek-v4-flash` không?
2. Task 1 sample `image_url` sống trên model/gateway đó không? (blocker nếu chuyển official DeepSeek)
3. Product muốn cache luna giữ nguyên hay force-regen sau swap?
4. Có set `thinking: disabled` ngay từ đầu không, hay chờ smoke?
5. `LEARNING_CONTENT_API_KEY` riêng có sẵn chưa, hay chỉ đổi model name trên cùng key?

---

Sources: code path:line ở trên; DeepSeek official API docs (2026-08); in-repo Task 1 env-override case study `docs/system-architecture.md:318` + `grading-openai-runtime.ts:20-31`.
