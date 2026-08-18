# Red-team vibe — Security Adversary (post-#227)

Date: 2026-08-18  
Lens: authz/GET-mutation, cache integrity, fail-closed bypass, #227 language-gate regression, DTO/admin contract  
Roles: Fact Checker + Contract Verifier  
Plans: `plans/260818-1218-task-1-image-grounded-learning-content/{plan,phase-01-start,phase-02-wire-inventory-into-task-1-surfaces,phase-03-prewarm-inherit-and-live-smoke}.md`

Không re-litigate lock 1–10 hay bảng Accept/Reject cũ (presence-only, essay fallback *nếu P2 thật sự cắt*, CAS, admin validity AND *nếu file đúng*, T2 omit key, smoke `$unset` inventory, public lazy cost, serialize injection, watermark, generic warehouse).

Verdict: **HOLD**. Baseline #227 làm P2 citation đè test English-leak; P1 `$unset` biến public GET thành write phá cache; colloc serve-stale + admin PATCH strip stamp phá fail-closed / admin integrity.

---

## Finding 1: Public GET persist inventory `$unset` G/C/E — write phá hủy không auth

- **Severity:** Critical
- **Location:** Phase 1, Requirements CAS/`$unset` siblings; Phase 2 public GET miss → `getOrGenerate`; lock 6
- **Flaw:** P1: persist inventory **mới** (first write / hash khác) `$unset writingGuide collocationSuggestions sampleEssayFrameworks` trên cùng filter. P2 móc inventory vào public GET (controller không auth, không force query). Sau deploy mọi T1 published thiếu inventory → GET miss → luna → `$unset` 3 surface. Lock 6 *stamp* đã khiến surface cũ (không `visualContentHash`) **không** `current` — `$unset` thừa cho freshness, chỉ thêm destructive write. `#227` generate-path `validateGeneratedWritingGuide` → `not_vietnamese` không persist (`writing-guide.service.test.ts:557-573`). Thứ tự: `$unset` **trước** Flash thành công.
- **Failure scenario:** Attacker (hoặc user đầu) `GET /writing-questions/:id/writing-guide` trên T1 live. Inventory first-write xóa guide/colloc/essay admin đã sửa. Flash dính `not_vietnamese` (inventory English labels, Finding 8) → 503, Mongo còn inventory, 3 surface trống. Catalog T1 mất learning content qua GET.
- **Evidence:**
  - `phase-01-start.md` Requirements: persist mới → `$unset` G/C/E
  - `apps/api/src/writing-questions/writing-questions.controller.ts:54-67` — GET guide, 0 guard
  - `apps/api/src/writing-questions/writing-guide.service.ts:294-298` — force `$unset` writingGuide trước gen; P1 copy pattern sang inventory
  - `apps/api/src/writing-questions/writing-guide-model-output.ts:73-85` — language sau parse, generate-only
  - `apps/api/src/writing-questions/writing-guide.service.test.ts:557-573` — English 2 lần → 0 persist
  - Lock 6: hit cần `visualContentHash === imageContentHash` — stamp vắng = miss, không cần xóa bytes
- **Suggested fix:** Cấm `$unset` siblings trên public GET. Stamp gate đủ để miss. Nếu vẫn `$unset`: chỉ admin/force, **sau** surface mới persist thành công. Inventory miss public: persist inventory thôi, đừng đụng G/C/E.

---

## Finding 2: Colloc public serve-stale nuốt inventory throw — fail-closed giả

- **Severity:** High
- **Location:** Phase 2, colloc `generateWithAI` / freshness; lock 5 (chỉ nêu guide + essay)
- **Flaw:** P2 fail-closed T1 cho guide (xóa `validateGuideImage`) và essay (cắt fallback). Colloc **không**. Public `generateAndPersistSuggestionsUncached` catch → serve `question.collocationSuggestions` **in-memory** (doc lúc load). `suppressStale` chỉ `force || allowUnpublished`. Inventory throw (bytes invalid / luna fail) hoặc Flash fail → 200 colloc độc. Snapshot sống sau P1 `$unset` Mongo — `$unset` không xóa field trên object đã load.
- **Failure scenario:** Deploy. T1 còn colloc warehouse version-current, chưa stamp. `GET .../collocations` miss → `inventory.getOrGenerate` fail (CMS 5xx, non-image, timeout 5s) → catch → 200 warehouse. Ảnh OK nhưng Flash fail sau `$unset`: memory vẫn stale → 200 độc, Mongo trống. Lock 5 / criterion “0 warehouse” chết trên surface public.
- **Evidence:**
  - `apps/api/src/writing-questions/collocation.service.ts:184-217` — serve-stale public; `stale = question.collocationSuggestions`
  - `apps/api/src/writing-questions/collocation.service.ts:88-97,124-127` — freshness hôm nay version+parse only (P2 thêm stamp nhưng **không** tắt stale)
  - `phase-02` Functional fail-closed: chỉ guide + essay `sample-essay.service.ts:43-46`; colloc “vẫn string-only”
  - `apps/api/src/writing-questions/writing-questions.controller.ts:70-84` — public GET colloc
- **Suggested fix:** T1 + inventory/vision fail: `throw` (giống `suppressStale`). Đừng serve stale khi miss do stamp/inventory. Test: invalid image → colloc 503, không 200 groups cũ.

---

## Finding 3: Admin PATCH strip `visualContentHash` — public GET đè bản admin

- **Severity:** High
- **Location:** Phase 2, admin validity AND stamp; Related Code “type field only”
- **Flaw:** P2 bắt public/admin `current` khi stamp === inventory hash. `updateWritingGuide` / `updateCollocations` `$set` **cả object** `{ sections, generatedAt, version }` / `{ groups, generatedAt, version }` — không stamp. No-op path hardcode `validity: 'current'`. Sau AI gen có stamp, admin sửa 1 hint → stamp bay → public `isFreshGuide` miss → lazy Flash **ghi đè** admin. `createSampleSourceHash` digest cả `writingGuide` → mất stamp đổi essay hash → `publicWillLazyRegenerate`.
- **Failure scenario:** Operator force G (có stamp). Sửa `paraphraseHint` (typo). PATCH 200 `validity: current`. User GET writing-guide → miss → regen → mất edit. Admin tin “current”.
- **Evidence:**
  - `apps/api/src/admin/admin-question-learning-content.service.ts:155-189` — no-op `validity: 'current'`; `$set writingGuide` không stamp
  - `apps/api/src/admin/admin-question-learning-content.service.ts:205-231` — colloc PATCH cùng lỗ
  - `apps/api/src/writing-questions/writing-guide.service.ts:108-115` — hit trả cache; miss → persist đè
  - `phase-02` Related: admin service “validity AND stamp” + “type field only; validity tự theo hash” — **không** “PATCH preserve/write stamp”
- **Suggested fix:** PATCH `$set` giữ `visualContentHash` cũ (copy từ cache) hoặc copy inventory hash hiện tại. No-op/GET dùng cùng predicate P2. Test: T1 PATCH 1 field → stamp còn; public GET 0 regen.

---

## Finding 4: P2 citation sau #227 đè test English-leak — cook có thể xóa cổng `not_vietnamese`

- **Severity:** High
- **Location:** Phase 2 Tests; plan.md Validation “preserve `validateGeneratedWritingGuide`”
- **Flaw:** P2: flip block lenient `writing-guide.service.test.ts:509-604`; official-host “vẫn” `:553-575`. Sau PR #227: `:510-575` = `ENGLISH_TASK1_SECTIONS` + describe **English cache vs generate-path** (serve English cache; reject persist English). Lenient describe bắt đầu `:577`. Official flatten thật `:621-643`. Flip theo line range = đụng/xóa test #227. Cite 553-575 giờ là assert English cache, không phải `max_tokens`/`thinking`.
- **Failure scenario:** Cook “flip 509-604”. Test `does not persist when generate returns English twice` mất. Generate-path bỏ `validateGeneratedWritingGuide` (hoặc nuốt `not_vietnamese`) vẫn CI xanh nếu chỉ nhìn lenient/image_url. English teacher-hint T1 vào cache public. Đúng bug #227 vừa merge.
- **Evidence:**
  - `phase-02` Tests: `writing-guide.service.test.ts:509-604` và `:553-575`
  - `apps/api/src/writing-questions/writing-guide.service.test.ts:510-575` — #227 English
  - `apps/api/src/writing-questions/writing-guide.service.test.ts:577` — describe lenient
  - `apps/api/src/writing-questions/writing-guide.service.test.ts:621-643` — official host
  - `apps/api/src/writing-questions/writing-guide.service.ts:333` — generate gọi `validateGeneratedWritingGuide`
  - `apps/api/src/writing-questions/writing-guide-model-output.ts:76-85`
  - `plan.md` Validation: “P2 must keep this generate-path gate”
- **Suggested fix:** Cite **describe name** + line hiện tại (`:577+` lenient; `:621` official; **giữ** `:518-575`). Thêm test: generate + inventory text vẫn fail English 2 lần, 0 persist. Cấm xóa describe English.

---

## Finding 5: `hasWritingGuide` / `computeSurfaceFlags` không nằm file P2 — admin list xanh, public miss

- **Severity:** High
- **Location:** Phase 2 Requirements “`hasWritingGuide` / `computeSurfaceFlags` cùng AND”; Related Code Files **không** có `admin-writing-questions.service.ts`
- **Flaw:** Contract: `hasWritingGuide` = public **sẽ không** lazy-gen. Flag tính ở `computeSurfaceFlags` (`admin-writing-questions.service.ts:587-613`) = version + `isCachedWritingGuideCurrent` — **không** inventory/stamp. P2 ownership: admin-question-learning-content (GET surface validity) + `toResponse` “đã omit”. Cook theo file list **không** sửa list flags. UI badge G✓ (`admin-questions-table.tsx:117-120`) trên T1 độc. Finding 4/10 cũ “applied” nhưng file chủ **vẫn ngoài** Modify.
- **Failure scenario:** Admin list toàn T1 xanh (version-current, chưa stamp). Không force. Public GET miss → luna+Flash (lock 8) hoặc 503. Operator tin “đã có guide”.
- **Evidence:**
  - `packages/contracts/src/admin-writing-questions-contracts.ts:45-46` — contract
  - `apps/api/src/admin/admin-writing-questions.service.ts:567-613` — `toResponse` + `computeSurfaceFlags`
  - `apps/web/src/app/components/admin-questions-table.tsx:117-120`
  - `phase-02` Related/ownership: không list `admin-writing-questions.service.ts` (chỉ `:567-585` omit DTO)
- **Suggested fix:** Thêm file vào P2 Modify. T1 `hasWritingGuide`/`hasCollocations` AND inventory current AND stamp. Test: T1 version-current, 0 inventory → `hasWritingGuide=false`.

---

## Finding 6: P2 bước implement không `$set visualContentHash` — mọi public GET thành miss vĩnh viễn

- **Severity:** High
- **Location:** Phase 2 Implementation Steps 2–3 vs Requirements stamp
- **Flaw:** Requirements: persist guide/colloc **phải** `$set` stamp. Steps: gọi inventory, bỏ `imageUrl`, xóa `validateGuideImage`, append envelope. **Không** đổi shape `$set`. Code hiện tại:
  - guide: `{ sections, generatedAt, version }` (`writing-guide.service.ts:370-373`)
  - colloc: `{ groups, generatedAt, version }` (`collocation.service.ts:191-193`)
  Freshness P2 cần stamp. Persist không stamp → mỗi GET miss → inventory reuse (0 luna sau lần 1) + Flash **mọi** request. Throttle global 60/phút. `userId` log `'system'`.
- **Failure scenario:** Ship. User A tạo inventory. Mọi GET writing-guide/colloc sau đó vẫn gen Flash. Cost + latency. Attacker loop 3 surface × N id.
- **Evidence:**
  - `phase-02` Implementation 2–3 vs Functional stamp
  - `apps/api/src/writing-questions/writing-guide.service.ts:370-373`
  - `apps/api/src/writing-questions/collocation.service.ts:191-193`
  - `apps/api/src/writing-questions/writing-guide.service.ts:299` — `operatorUserId ?? 'system'`
- **Suggested fix:** Step bắt buộc: `$set` `writingGuide.visualContentHash` / `collocationSuggestions.visualContentHash` = `inventory.imageContentHash`. Test: persist có stamp → GET 2 không gọi Flash.

---

## Finding 7: Essay fallback — Risk P2 mâu thuẫn Accept; P1 không `$unset sampleEssay` legacy

- **Severity:** High
- **Location:** Phase 2 Functional vs Risk; Phase 1 `$unset` list
- **Flaw:** Accept cũ: T1 không `firstCleanTask1Fallback`. Functional P2: T1 gen fail → throw. Risk P2 **còn**: “Fallback chỉ khi gen fail; miss inventory vẫn gen. Không sửa fallback shape (ngoài scope)”. Mitigation mô tả bug hiện tại. P1 `$unset` `sampleEssayFrameworks` — **không** `sampleEssay`. Fallback đọc framework version cũ **và** `question.sampleEssay` nếu overview không số (`sample-essay.service.ts:64-75`). Cook theo Risk = warehouse essay 200 khi inventory/Flash fail.
- **Failure scenario:** GET sample-essay, vision/Flash fail. Catch → `firstCleanTask1Fallback` → legacy `sampleEssay` (warehouse/kiln, overview qualitative) 200. Criterion “0 warehouse” + lock 5 fail trên đúng surface.
- **Evidence:**
  - `apps/api/src/writing-questions/sample-essay.service.ts:42-46,64-75`
  - `phase-02` Functional (cắt fallback) vs Risk (ngoài scope)
  - `phase-01` `$unset` chỉ 3 field cache, không `sampleEssay`
  - `plan.md` Success: T1 essay không fallback độc
- **Suggested fix:** Xóa hàng Risk trái Functional. T1 catch: luôn throw. `$unset` thêm `sampleEssay` khi persist inventory mới **hoặc** fallback không đọc legacy T1. Test: invalid image → public essay 503.

---

## Finding 8: `#227` `not_vietnamese` × inventory English labels × drop `image_url`

- **Severity:** High
- **Location:** Phase 2 prompt T1 + preserve `validateGeneratedWritingGuide`; `writing-guide-language-check.ts`
- **Flaw:** `#227` cố ý: field Latin-only dài **fail dù cả field trong 1 cặp quote** (`writing-guide-language-check.ts:4-6,77-87`). P2 nhét inventory (label English verbatim: house/temple/stadium/…) + “chỉ dùng label trong inventory” + **cắt** `image_url`. `paraphraseHint` ≤25 từ; model dễ viết cả field = 1 câu English quoted từ inventory. `not_vietnamese` → 1 repair (`describeGuideRepairs`) **không** nói quote inventory labels. Fail → throw. Cộng Finding 1: `$unset` đã chạy. P2 chỉ “preserve validate”, không sửa system/repair cho nouns inventory.
- **Failure scenario:** Live map force/GET. Luna transcribe English. Flash `paraphraseHint` = `"The map illustrates an ancient house, temple and stadium by the sea."` → reject. Repair vẫn English. 503. Smoke “có house/temple/…” không chạy vì guide không 200.
- **Evidence:**
  - `apps/api/src/writing-questions/writing-guide-language-check.ts:4-6,31-39,77-87`
  - `apps/api/src/writing-questions/writing-guide.service.ts:333`
  - `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:125-140` — repair `not_vietnamese` không nhắc inventory
  - `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:17-18,35-36` — VI + classify từ image (P2 đổi sang inventory, chưa quote-labels)
  - `phase-01` transcribe verbatim; denylist không chặn proper noun English
- **Suggested fix:** System T1: teacher prose VI; label inventory **bắt buộc** trong ngoặc kép; cấm paraphraseHint = chỉ 1 câu English. Repair `not_vietnamese` nói rõ. Test fixture: inventory labels English + VI hint → parse OK; Latin-only quoted → `not_vietnamese`.

---

## Fact-check (sample ~10/phase)

### Phase 1

| Claim | Result |
|---|---|
| `task1VisualTypeSchema` `writing-question-contracts.ts:140` | **OK** |
| `overviewContainsSpecificFigures` `:19-22` | **OK** |
| `resolveQuestionVisualContentIdentity` `:22-76` | **OK** (fn `:22`, hash return `:71-76`) |
| `createGradingOpenAiClient` + env tại `grading-openai-runtime.ts:26-40` | **FAIL** — `:26-32` model; `:34-40` factory `{apiKey,baseURL}` không đọc env. Key: `grading.service.ts:55-60` |
| `runValidatedWritingGeneration` `:58` | **FAIL** — entry `:51`; `:58` = `previousIssues` (plan Validation đã ghi drift, P1 **chưa** sửa) |
| Throw `'Missing or invalid Task 1 visual'` `:216` | **OK** (`sample-essay-framework.service.ts:215-216`) |
| In-flight guide `:73,266-279` | **OK** |
| Flatten official `:33-35,55-56` | **OK** |
| `AiUsageType` chưa có `task1_visual_inventory` `:3-10` | **OK** |
| Module providers `:14-21` | **OK** |
| Rewrite policy `:40-44` | **OK** (`grading-rewrite-source.ts`) |

### Phase 2

| Claim | Result |
|---|---|
| `validateGuideImage` lenient `:306-309,386-394` | **OK** |
| `isFreshGuide` version+parse `:246-251` | **OK** |
| `firstCleanTask1Fallback` `:43-46` | **OK** (helper `:64-75`) |
| `createSampleSourceHash` `ielts-writing-framework/sample-source-identity.ts:32-42` | **OK** (path đã sửa; chưa có inventory key) |
| Colloc doc không `imageUrl`/`visualInventory` `:31-47` | **OK** |
| `image_url` guide builder `:44-48`; essay `:61-63` | **OK** |
| Admin validity version-only `:92,107` | **OK** |
| Versions: GUIDE `:62`, COLLOC `:29`, FRAMEWORK `:3` | **OK** |
| Admin generate inherit `:312-392` | **OK** |
| Public projection/mapper `:49-58,76,83-93`; admin `toResponse` `:567-585` omit | **OK** hôm nay |
| Flip tests `:509-604`; official `:553-575` | **FAIL** — #227 chiếm `:510-575`; official `:621+` |
| `computeSurfaceFlags` sẽ AND (Requirements) | **FAIL** — file không trong Modify |

### Phase 3

| Claim | Result |
|---|---|
| Prewarm `assertLocalOnlyRun` `:53-58` | **OK** |
| Apply guide short-circuit `:156-165` | **OK** (hiện version+parse; P3 sẽ đổi) |
| Dry-run inventory `:201-224` | **OK** |
| `--task` `prewarm-learning-content.command.ts:101-106` | **OK** (`:100-108`) |
| Docs note `:320` | **OK** |
| Colloc dry-run “AND inventory” | **GAP** — step 2 không AND `collocationSuggestions.visualContentHash` (P2 public thì có) |

---

## Callers (hàm plan đổi)

| Symbol | Callers |
|---|---|
| `createSampleSourceHash` | `sample-source-identity.ts:32` (def); `sample-essay.service.ts:80`; `sample-essay-framework.service.ts:170,229,356`; `admin-question-learning-content.service.ts:259,409,435`; tests cùng module + admin/essay |
| `isFreshGuide` | private `writing-guide.service.ts:246` — `getOrGenerateGuide:108`, `prewarmQuestion:142`, `prewarmGuides:189,201`. P3 copy predicate riêng (`isFreshPrewarmGuide`) — lệch = bug |
| `validateGuideImage` | private `:386` — chỉ `generateAndPersistGuideUncached:309`. Xóa = T1 builder vẫn nhận `question.imageUrl` nếu vẫn spread doc |
| `mapDocToResponse` | private `writing-questions.service.ts:83` — `findQuestions:65`, `findOneById:80`. Projection đã omit inventory |
| `firstCleanTask1Fallback` | private `sample-essay.service.ts:64` — chỉ catch `:44`. Legacy `sampleEssay` vẫn đọc được |
| `validateGeneratedWritingGuide` | `writing-guide.service.ts:333`; `admin-question-learning-content.service.ts:143` (PATCH). **Không** nằm `isCachedWritingGuideCurrent` (`:97-100` dùng `parseGeneratedWritingGuide`) |
| `computeSurfaceFlags` | `admin-writing-questions.service.ts:583,587` — list/get admin. P2 không sở hữu file |

---

## Contract verification

| Contract | Plan | Code | Result |
|---|---|---|---|
| Public DTO không `visualInventory` | Không thêm mapper | Projection + `mapDocToResponse` omit; Zod `writingQuestionResponseSchema` không field đó | Đúng hiện tại; P2 không thêm test omit |
| `WritingGuideResponse` không stamp/inventory | Serve `{questionId,sections,generatedAt,version}` | `writing-guide.service.ts:110-115` explicit | OK nếu không spread cache |
| `hasWritingGuide` = public không lazy-gen | Requirements AND; file list không sửa | version+parse only | **Vỡ** sau lock 6 |
| Admin PATCH `validity: current` | AND stamp | Hardcode current; `$set` xóa stamp | **Vỡ** |
| Fail-closed T1 | Guide+essay; colloc im lặng | Colloc serve-stale; essay fallback còn; Risk P2 mâu thuẫn | **Vỡ** colloc + có thể essay |
| `#227` generate language gate | Preserve | Cite test đè block #227 | **Rủi ro regress** |
| T2 hash omit `visualInventoryDigest` | Snippet `if task==='task1'` | Hash keys cố định 6 field | Plan đúng nếu cook theo snippet |
| GET idempotent | Public lazy + P1 `$unset` | GET mutate 3 cache | **Vỡ** HTTP GET |

---

## Checklist

- [x] Concurrency: `$unset` vs in-memory colloc stale; inventory in-flight không bảo vệ siblings — F1, F2
- [x] Error boundaries: public 503 generic; colloc nuốt throw — F2
- [x] API contracts: `hasWritingGuide`, PATCH validity, GET mutate — F1, F3, F5
- [x] Authz: unauth GET destructive write — F1
- [x] Data integrity: admin đè; English leak regress; warehouse stale — F3, F4, F2, F7
- [x] Fact-check paths/#227 line drift — F4 + bảng
- [x] `#227` language × inventory — F8

## Recommended actions (trước cook)

1. Bỏ `$unset` G/C/E trên public inventory persist (F1).
2. T1 colloc: tắt serve-stale khi miss inventory/stamp (F2).
3. PATCH admin preserve stamp; sửa `computeSurfaceFlags` trong `admin-writing-questions.service.ts` (F3, F5).
4. Sửa citation test #227; step persist stamp tường minh (F4, F6).
5. Khóa Functional essay throw; xóa Risk trái; sửa prompt/repair `not_vietnamese` (F7, F8).

## Unresolved questions

- Prod có bao nhiêu T1 published? (bán kính F1/F6)
- Có T1 cache English `#227` trên prod không? (GET đầu vừa xóa vừa 503)
- User có chấp nhận GET không được `$unset` không? (lock 6 chữ vs stamp gate)

Status: DONE_WITH_CONCERNS
Summary: Plan post-#227 vẫn biến public GET thành write xóa G/C/E; colloc/essay fail-closed thủng; citation P2 đè test English-leak; admin PATCH/list lệch stamp.
Concerns/Blockers: F1–F5 block cook như viết. Sửa `$unset`/serve-stale/PATCH+flags/test cites trước P2.
