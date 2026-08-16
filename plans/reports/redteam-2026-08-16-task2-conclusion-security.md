# Redteam — Security Adversary — Task 2 missing conclusion plan

Date: 2026-08-16  
Role: Security Adversary / Fact Checker (Light)  
Target: `plans/260816-2032-task-2-missing-conclusion/`  
Docs impact: none

Plan giả định cache Mongo là "bytes đã validate một lần". Researcher tự thừa nhận doc có thể bị stamp version **không qua parser**. Parse-on-read validate **bản clone JSON**, rồi serve / neo prompt bằng **object gốc**. GET public, không AuthGuard, miss = trả tiền OpenAI. Đó không phải bugfix vô hại.

---

## Finding 1: Parse-fail trên GET public = máy phát AI không auth
- **Severity:** Critical
- **Location:** Phase 1 Architecture + Risk; Phase 2 Architecture; `plan.md` Goal 2
- **Flaw:** Plan biến cache hit rẻ (`version === GUIDE_SCHEMA_VERSION`) thành miss + `generateAndPersistGuide` / `generateOnDemand`. `WritingQuestionsController` không `AuthGuard`. `ThrottlerGuard` mặc định 60 req/phút/IP. `GET /writing-questions` public, trả id.
- **Failure scenario:** Deploy xong, attacker (hoặc traffic thật) `GET /writing-questions?limit=50` rồi bắn `GET /writing-questions/:id/writing-guide` và `.../sample-essay`. Mọi doc v2 3-part (số lượng prod **không đo** — researcher Q1 mở) thành 1–2 vòng `runValidatedWritingGeneration` (initial+repair). `inFlight` chỉ trong process; N replica = N lần gọi. Hết quota OpenAI → user thật 503. Plan ghi "1 AI call" / "Chấp nhận".
- **Evidence:** `apps/api/src/writing-questions/writing-questions.controller.ts:8-14,54-67,86-99` (no guard); `apps/api/src/app.module.ts:41-45,73-75` (60/min); `apps/api/src/writing-questions/writing-questions.service.ts:27-67` (list id public); `apps/api/src/writing-questions/writing-guide.service.ts:102-111,270-331`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:152-156,176-219`.
- **Suggested fix:** Auth + quota riêng cho generate-on-read; hoặc prewarm/admin-only regen; feature flag + cap số gen/process; đo số doc bẩn trước land. Không mở paid generate trên GET public.

## Finding 2: Validate clone, serve bytes gốc — extra field sống sót
- **Severity:** Critical
- **Location:** Phase 1 Architecture + step 3; Risk "Lỡ serve result.sections"
- **Flaw:** `isCachedWritingGuideCurrent` parse `JSON.stringify({ sections })` qua `guideSectionSchema.safeParse` (zod **strip** unknown, không `.strict()`). Hit thì return `doc.writingGuide.sections` gốc. `writingGuideResponseSchema` không chạy trên response. FE `res.json()` không zod.
- **Failure scenario:** Doc stamp v2, đủ intro+body×2+conclusion+paraphrasing, cộng extra key (`html`, `items` giả, blob lớn, `__proto__` own-property). Clone qua zod → ok. GET trả extra. `GenericSectionView` đọc `title/content/items` từ `Record<string, unknown>` (`writing-guide-panel.tsx:310-334`). `items[].text` render text (React escape — XSS hiện tại yếu). Extra vẫn lọt API + hash sample (`digestCachedSurface` stringify cả `writingGuide`) + prompt sample (Finding 3). Plan **cấm** persist bản đã strip nên extra sống mãi.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:23-59,79-81`; `apps/api/src/writing-questions/writing-guide.service.ts:102-108`; `packages/contracts/src/writing-question-contracts.ts:104-111,192-209`; `apps/web/src/app/api-client.ts:81-86`; `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:161-192,310-334`; `apps/api/src/ielts-writing-framework/sample-source-identity.ts:27-42`.
- **Suggested fix:** Serve `result.sections` (zod output) hoặc `writingGuideResponseSchema.parse` trước return. Extra key = miss. Collocation: field riêng đã biết, không phải lý do serve object Mongo thô.

## Finding 3: Guide cache (kể cả extra / jailbreak) nhồi vào prompt sample
- **Severity:** High
- **Location:** Phase 2 Architecture `miss → generateOnDemand`; Phase 2 Risk "1 AI call"
- **Flaw:** Plan tăng `generateOnDemand`. `generateEntry` gọi `getOrGenerateGuide` rồi `buildAnchors` **cast** `writingGuide.sections` — không parse, không strip. `buildSampleEssayMessages` `JSON.stringify(anchors.guide.sections)` trong `serializeUntrustedWritingData` — chỉ escape `&<>`. System: "Develop EXACTLY its two body ideas".
- **Failure scenario:** (a) Guide 5-part + extra/injection trong `topicSentence`/`ideas`/`paraphraseHint` → parse-on-read hit → sample 3-part miss → model nhận JSON gốc, extra key nằm trong user message. (b) Guide bẩn 3-part: `getOrGenerateGuide` regen trước; nếu gen fail, sample throw, không fallback. (c) Guide regen ok: sample hash đổi (`writingGuideDigest`) → thêm 1 AI sample. Jailbreak trong field string hợp lệ zod đi thẳng vào model.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:145-156,173-180,262-276`; `apps/api/src/writing-questions/sample-essay-prompt-builder.ts:37-55,72-76`; `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:60-64`; `apps/api/src/ielts-writing-framework/sample-source-identity.ts:32-42`.
- **Suggested fix:** Neo sample chỉ bằng output parser (không extra). Đừng generate sample nếu guide parse fail. Coi `serializeUntrustedWritingData` là HTML escape, không phải chống injection.

## Finding 4: `task` ≠ `task1`|`task2` bỏ framework — parse-on-read thủng
- **Severity:** High
- **Location:** Phase 1 helper `isCachedWritingGuideCurrent(doc.task, …)`; Success "Generic 1-section → regen"
- **Flaw:** `hasTask2Framework` / `hasTask1Framework` chỉ chạy khi `task === 'task2'` / `'task1'`. Task khác: generic 1-section zod-ok → `ok: true` → serve. `WritingQuestionDoc.task` là `string`. List filter chỉ khi query `task1|task2`; GET by id không validate enum.
- **Failure scenario:** Import/admin/Mongo: `task: 'Task 2'` hoặc `'discussion'`, `writingGuide.version` hiện tại, sections generic 3 khối (đúng screenshot). Helper coi fresh. User vẫn thấy không Conclusion. Test đảo `:74-97` dùng `makeDoc` default `task: 'task2'` — không bắt bypass. Researcher đã flag; plan không khóa.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:61-68`; `apps/api/src/writing-questions/writing-guide.service.ts:33,69`; `apps/api/src/writing-questions/writing-guide.service.test.ts:27-44,74-97`; `apps/api/src/writing-questions/writing-questions.service.ts:6,40-42,70-76`.
- **Suggested fix:** `task` ∉ `{task1,task2}` = miss (hoặc 400). Test generic + `task: 'discussion'` không được serve.

## Finding 5: GET sample = 2 pipeline AI; plan nói 1
- **Severity:** High
- **Location:** Phase 2 Risk "`generateOnDemand` cũng parse rồi gen — 1 AI call"
- **Flaw:** Risk cite `framework :142-143` — đó là `findOne`, không phải parse. `generateEntry` **luôn** `getOrGenerateGuide` + collocation rồi mới gen essay. Phase 1 làm guide miss → AI guide rồi AI sample (mỗi cái initial+repair).
- **Failure scenario:** User bật sample (prefetch mount, staleTime 5 phút). Doc guide 3-part + sample 3-part + hash đúng. Một GET sample: guide gen (Finding 1) + sample gen. Guide fail → `throw guideResult.reason` — sample 503, không legacy. Plan vẽ "miss → generateOnDemand → 1 AI call".
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:137-168,176-219`; Phase 2 Risk row 2 cite `:142-143`; `apps/web/src/app/server-state-query-options.ts:9-13,48-50`.
- **Suggested fix:** Sửa risk cho đúng 2–4 provider calls. Circuit-breaker. Đừng claim 1 call. Test cascade: 3-part guide + 3-part sample đếm `chat.completions.create`.

## Finding 6: `JSON.stringify` ngoài try/catch — throw ≠ miss+regen
- **Severity:** High
- **Location:** Phase 1 helper; Phase 2 `currentEntry` copy framework `:249-255`
- **Flaw:** `parseGenerated*` chỉ catch `JSON.parse`. `JSON.stringify({ sections })` nằm ngoài. Throw → service throw → controller 503 generic, **không** generate. Plan: parse fail = miss + regen.
- **Failure scenario:** Cache bẩn BSON/`toJSON` throw, hoặc cây lớn làm stringify/parse/script-walk nổ CPU trên GET public (Finding 1). `checkGuideTextForForeignScript` walk mọi key **trước** zod — extra array MB vẫn bị walk. Hit path mới trả giá này mỗi request.
- **Evidence:** Phase 1 helper `JSON.stringify({ sections })`; `apps/api/src/writing-questions/writing-guide-model-output.ts:27-45`; `apps/api/src/writing-questions/sample-essay-model-output.ts:44-49`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:249-255`; `apps/api/src/writing-questions/writing-guide-script-check.ts:30-51`; `apps/api/src/writing-questions/writing-questions.controller.ts:62-66`.
- **Suggested fix:** try/catch stringify → `false`/undefined. Bound độ sâu/kích thước trước walk. Extra key khổng lồ = miss, không serve.

## Finding 7: `error.message` model/cache → repair prompt + usage log
- **Severity:** High
- **Location:** Phase 2 `currentEntry` + generate (reuse parser); Phase 1 `onAttempt` log
- **Flaw:** `parseGeneratedSampleEssay` catch: `issues: [error.message]`. `normalize` throw `Unsupported writing task: ${task}`. `describeWritingStructureRepairs` default: ``Fix structural issue: ${code}``. `describeAttemptFailure` + `logUsageAsync` cắt 300 ký tự — `providerError.message` hoặc issues. Phase 2 đốt generate nhiều hơn → kênh này nóng hơn.
- **Failure scenario:** `task` (CMS/import) chứa "Ignore rubric…". Mọi attempt parse fail ngay. Repair system nhận nguyên `task`. Usage log lưu 300 ký tự. HTTP 503 vẫn generic (`controller.ts:97-98`) — **client không thấy** — nhưng plan vẽ "rethrow generate error → 503" + test `/provider down/` đẩy implementer forward `error.message` ra HTTP. `GlobalExceptionFilter` spread `HttpException` object (`:32-36`). `if (error instanceof HttpException) throw error` (`:95`) = bypass wrap nếu ai đó throw HttpException có detail.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-model-output.ts:14-16,62-64`; `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:99-101`; `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:38-44,95-100`; `apps/api/src/writing-questions/writing-guide.service.ts:313-318`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:120-128,208-213`; `apps/api/src/writing-questions/learning-content-prewarm.service.ts:88-101`; `apps/api/src/global-exception-filter.ts:32-36`; Phase 2 step 4 test `/provider down/`.
- **Suggested fix:** Issues chỉ code cố định (như guide `structure`). Cấm `error.message` vào repair/log. Giữ 503 generic. Test HTTP body, không chỉ service throw.

## Finding 8: Persist model sau parse — updateOne không khóa version; sample persist ok nhưng neo bẩn
- **Severity:** Medium
- **Location:** Phase 1 `generateAndPersistGuide` (cite `:290`); Phase 2 persist via `generateOnDemand`
- **Flaw:** Ghi guide: `$set writingGuide` filter chỉ `_id+status` — không version, không parse stamp. Hai miss đua (khác process) ghi đè. Sample persist `generated.value` (đã normalize id+content) — tốt hơn guide. Sample `updateOne` không filter `writingGuide`; hash lấy guide **sau** gen; TOCTOU guide đổi giữa neo và hash — sẵn có, plan tăng tần suất.
- **Failure scenario:** Replica A/B cùng miss. Cả hai persist. User có thể nhận sections khác response vs Mongo. Sample neo guide đang regen. Plan "đã parse lúc ghi :290" đúng cho **một** process.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:323-331`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:221-246`; `apps/api/src/writing-questions/writing-guide.service.ts:64-67` (inFlight local).
- **Suggested fix:** `updateOne` kèm `writingGuide.version` cũ / missing. Sample: hash+persist cùng snapshot guide đã parse.

---

## Fact Checker (Light) — sample ≤5 claim / phase

### Phase 1

| # | Claim | Verdict |
|---|--------|---------|
| 1 | Gate version-only `writing-guide.service.ts:99-108,123-135,182-194` | **VERIFIED** (`:102`, `:135`, `:182`, `:194`) |
| 2 | Parser + `hasTask2Framework` `:23-68,88-101` | **VERIFIED** (`writing-guide-model-output.ts:23-68,88-101`) |
| 3 | Prewarm short-circuit `learning-content-prewarm.service.ts:156-160,190-203` | **VERIFIED** (`:158-160` apply skip; `:202` inventory version-only) |
| 4 | Invert lock test `:74-97` serve generic 1-section + current version | **VERIFIED** (`writing-guide.service.test.ts:74-97`; `makeDoc` default `task: 'task2'` `:39`) |
| 5 | FE `writing-guide-panel.tsx:156-176`; static Conclusion `:443-445` | **FAILED** path thật `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`. `:156-176` ≈ AIGuide (conclusion `:176-177`). `:443-445` = Body 1. Conclusion = `:450-452`. |

### Phase 2

| # | Claim | Verdict |
|---|--------|---------|
| 1 | `currentEntry` hash-only `:50-54` | **VERIFIED** (`sample-essay.service.ts:50-54`) |
| 2 | `normalize` throw `:30-35` **trước** try/catch generate `:35-36` | **FAILED** throw `:30-35` đúng; `toResponse` hit `:36`; `try` generate `:39-46` không phải `:35-36` |
| 3 | Controller 503 `:94-98` | **VERIFIED** — body generic `'Sample essay generation failed'` (`:97-98`), không leak `error.message` ra client |
| 4 | Framework parse-on-read `:249-255`; `isEntryCurrent` `:76-79` | **VERIFIED** |
| 5 | Tests `:36-67` 4-part hit; `:95-117` legacy 4-part | **VERIFIED** |
| * | Risk `generateOnDemand` parse `:142-143` | **FAILED** `:142-143` = `findOne`. Parse cache = `:249-255`. Validate gen = `:187-194`. |

Claim version: `GUIDE_SCHEMA_VERSION` `packages/contracts/src/writing-question-contracts.ts:59` = `'2026-08-15-v2'` **VERIFIED**. `IELTS_WRITING_FRAMEWORK_VERSION` `ielts-writing-framework.ts:3` = `'2026-08-15-v1'` **VERIFIED**. Persist parse lúc ghi `:290` **VERIFIED** (validate `:289-299`; `$set` parse result `:324-331`).

---

## Scout (edge)

- GET guide/sample **public**; list id public; throttle 60/min.
- `authFetch` web **không** gắn `Authorization` (`api-client.ts:31-38`) — client "auth" là hình thức.
- HTTP 503 guide/sample **đã** generic. Rò rỉ nằm ở log/usage/repair/prewarm records, không phải JSON 503.
- Sample `toResponse` normalize còn `{id,content}` — an toàn hơn guide serve thô.
- `learning-content-prewarm` `NODE_ENV==='production'` only; `prewarmGuides` **không** chặn prod.
- Prod chưa đếm doc bẩn. Blast radius unknown.
- XSS FE hiện tại thấp (text node). Extra key + prompt injection + cost DoS mới là threat thật.

---

## Plan tasks

- Phase 1/2: **chưa impl** (status todo/pending).
- Không recommend land khi Finding 1–4 chưa xử lý.
- Next: đo Atlas; khóa generate sau auth/quota; serve parsed sections; `task` enum fail-closed; sửa cite sai trước cook.

---

## Unresolved questions

1. Prod: bao nhiêu Task 2 `writingGuide.version==='2026-08-15-v2'` thiếu `kind==='conclusion'`? (researcher Q1 — plan vẫn Open questions: None)
2. Có doc `task` không phải `'task1'|'task2'` không?
3. Ai được phép trigger generate-on-read sau deploy — user anonymous, user signed-in, hay chỉ CLI?

Status: DONE  
Summary: Plan parse-on-read validate clone rồi serve/neo bytes gốc trên GET không auth; miss thành máy phát OpenAI. Cite FE/try-catch/framework 142 sai.  
Concerns/Blockers: Finding 1–4 block land nếu không đổi auth/serve-parsed/`task` fail-closed.
