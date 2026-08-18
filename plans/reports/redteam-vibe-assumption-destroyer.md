# Red-team (vibe delta): Assumption Destroyer — Task 1 image-grounded

**Date:** 2026-08-18  
**Lens:** Assumption Destroyer + Fact Checker + Contract Verifier + Scope Auditor  
**Baseline:** PR #227 đã merge language check vào generate path. Lock 1–10 + Approach B **không** reopen.  
**Scope:** `plans/260818-1218-task-1-image-grounded-learning-content/{plan,phase-01,phase-02,phase-03}.md` vs live code. Read-only. Không sửa plan.

Không lặp bảng Red Team 1–13 (presence-only, essay fallback-as-known, public luna cost, injection, CAS `hash===live`, watermark, path hash, P2/P3 colloc overlap, typo lock 13, admin GET validity, denylist, T2 `'absent'`, smoke `$unset` inventory).

**Scout (trước review):** `visualInventory` lifetime = Mongo full-doc (public projection omit; admin `findOne` không projection; PATCH `$set` object nguyên; `HIDDEN_KEYS` chưa có field). In-flight `Map<questionId, Promise>` = Nest singleton / process-local, key không có hash. `AiUsageType` chỉ union + insert; stats group theo `model`.

**Verdict:** Stamp gate (lock 6) **chết** trên admin PATCH cùng file P2 đã sở hữu. #227 `not_vietnamese` **đụng** inventory noun tiếng Anh — plan chỉ nói “preserve”, không phân tích tương tác. Colloc serve-stale + essay `allSettled` vẫn 200 warehouse. P3 colloc dry-run **quên stamp**. `hasWritingGuide` contract không có owner file.

---

## Finding 1: Admin PATCH xóa `visualContentHash` rồi hardcode `validity: 'current'`

- **Severity:** Critical
- **Location:** Phase 2, section "Requirements" (stamp trên `writingGuide`/`collocationSuggestions`) + "Related Code Files" (`admin-question-learning-content.service.ts` — validity AND, **không** nhắc write path)
- **Flaw:** Lock 6 / P2 freshness = surface stamp `===` `visualInventory.imageContentHash`. Admin PATCH **thay cả object** cache: chỉ `sections|groups` + `generatedAt` + `version`. Stamp biến mất. Response PATCH **gán** `validity: 'current'` — không đi qua helper P2. Cùng file P2 sửa GET validity, cook theo requirement sẽ bỏ write path.
- **Failure scenario:** Operator force/smoke xong, sửa 1 hint guide (hoặc 1 colloc). `$set` xóa stamp. Public GET: stamp `undefined !==` hash → miss → Flash **đè** bản admin. Admin UI vẫn xanh (`current`). `assertEssayDependenciesCurrent` (nếu P2 chỉ vá GET) có thể vẫn cho essay generate trên guide vừa bị xóa stamp. Success “stamp lệch = miss” + “admin validity AND stamp” + “không endpoint mới / inherit generate” → vòng regen đè edit, 3 surface không neo inventory.
- **Evidence:**
  - `apps/api/src/admin/admin-question-learning-content.service.ts:171-176` — `$set writingGuide: { sections, generatedAt, version }` (không stamp)
  - `:183-188` — return `validity: 'current'` cứng
  - `:220-228` — colloc PATCH cùng pattern
  - `:46-54` — type `writingGuide`/`collocationSuggestions` **không** có `visualContentHash`
  - `phase-02-wire-inventory-into-task-1-surfaces.md:21,29,64` — stamp + GET validity; 0 dòng PATCH preserve
- **Suggested fix:** PATCH `$set` **giữ** `visualContentHash` cũ (hoặc `$set` field lẻ, không replace object). Return validity = helper P2 (inventory + stamp), không literal `'current'`. Test: PATCH T1 → stamp còn; public GET 0 Flash.

---

## Finding 2: #227 `not_vietnamese` vs inventory label English — generate T1 503 sau 1 repair

- **Severity:** High
- **Location:** Phase 2, "Impact on Phases" / cook note “preserve `validateGeneratedWritingGuide`”; Phase 1 prompt “transcribe verbatim”
- **Flaw:** Plan coi language check là constraint giữ nguyên, không phải tương tác. Generate path **sau parse** chạy `checkGuideTeacherLanguage`. Field T1 (`paraphraseHint` ≤25 từ, `overviewHint` ≤30, `dataGrouping`/`comparisonFocus` ≤25) fail nếu Latin ≥8 chữ **và** không dấu **và** không function-word VI — kể cả khi cả field nằm trong một cặp quote (`writing-guide-language-check.ts:4-5,82-87`). Inventory live map = `house/temple/stadium/toilet/palace/sea` (English). Flash “chỉ dùng label trong inventory” nhét noun English vào hint → `not_vietnamese` → 1 repair → throw. GET guide 503. Success “0 warehouse + có house/temple…” **không đo được** vì surface không generate.
- **Failure scenario:** Inventory đúng (có temple/stadium). Guide lần 1: `paraphraseHint` = “The map shows an ancient temple, a stadium and the sea.” hoặc list Latin dài. `checkGuideTeacherLanguage` fail. Repair `not_vietnamese` bảo viết VI nhưng **được** giữ IELTS terms / quoted English. Model giữ label unquoted → lần 2 fail → không persist (`writing-guide.service.test.ts:557-573`). Public 503. Smoke P3 đọc GET nouns → fail.
- **Evidence:**
  - `apps/api/src/writing-questions/writing-guide-model-output.ts:76-85` — generate-only language gate
  - `apps/api/src/writing-questions/writing-guide-language-check.ts:77-87` — Latin-only dài fail
  - `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:33-36` — cap 25/30 từ VI; “Classify from … attached image”
  - `apps/api/src/writing-questions/writing-guide.service.test.ts:557-573` — English ×2 → 0 persist
  - `plan.md:188-189` — “P2 must keep this generate-path gate” — 0 phân tích noun English
- **Suggested fix:** Prompt T1: mọi label inventory **bắt buộc** trong ngoặc kép; hint còn lại VI có dấu. Test fixture inventory `ancient temple`/`stadium` → generate pass language check. Đừng nới `checkGuideTeacherLanguage`.

---

## Finding 3: Colloc serve-stale + essay `allSettled` neo warehouse dù stamp miss

- **Severity:** High
- **Location:** Phase 2, Implementation step 3 “Gọi inventory trước AI”; Phase 2 Architecture (miss → Flash persist)
- **Flaw:** P2 không đụng `generateAndPersistSuggestionsUncached` catch serve-stale. Inventory “trước AI” vẫn nằm trong `try` (`generateWithAI`). Inventory throw **hoặc** Flash fail → catch trả colloc **cũ** (warehouse) HTTP 200. Stamp trên object cũ không được re-check khi return. Essay `generateOnDemand` `allSettled` G+C: C **rejected** thì essay vẫn chạy; C **fulfilled** với stale warehouse thì essay **neo** colloc độc. Lock 5 fail-closed + success “0 warehouse” chết trên colloc/essay dù guide 503.
- **Failure scenario:** Sau deploy, stamp lệch. GET colloc → generate. Luna timeout / Flash lỗi / inventory throw trong try → serve-stale warehouse. Student 200. GET essay: C không throw → `buildAnchors` lấy warehouse colloc → essay inherit “visitor centre”. P2 bỏ T1 fallback essay **không đủ** — path thành công mới độc.
- **Evidence:**
  - `apps/api/src/writing-questions/collocation.service.ts:184-216` — public catch → stale groups
  - `:199-202` — `suppressStale` chỉ `force` / `allowUnpublished`
  - `apps/api/src/writing-questions/sample-essay-framework.service.ts:197-207` — C reject chỉ `console.warn`, không throw
  - `phase-02-wire-inventory-into-task-1-surfaces.md:72` — “Gọi inventory trước AI” (không: ngoài try / disable stale khi stamp miss)
- **Suggested fix:** T1 + (inventory miss **hoặc** stamp lệch): `suppressStale=true`. Inventory **trước** `try`. Essay: C reject khi T1 + stamp miss → throw, đừng neo stale.

---

## Finding 4: P3 colloc dry-run quên stamp — lock 6 nửa vời

- **Severity:** High
- **Location:** Phase 3, Implementation step 2 + helper `isFreshPrewarmGuide`
- **Flaw:** Lock 6 (sau Accept #1): T1 hit = version+parse **và** stamp **và** inventory current. P3 guide helper AND stamp (`phase-03:64-71`). Colloc dry-run: “T1 thêm inventory current, **không chỉ** `COLLOCATION_PROMPT_VERSION`” — **không** `visualContentHash`. Apply colloc gọi `prewarmQuestion` (P2 AND stamp) — dry-run và apply **lệch**. Operator tin dry-run `cached` → không `--apply` / không force → public miss + Flash (hoặc serve-stale Finding 3).
- **Failure scenario:** Inventory đã persist (GET guide đầu). Colloc version `2026-08-15-v1` parse OK, **không** stamp. Dry-run: inventory current → `cached`. Apply short-circuit nếu cook copy dry-run: skip. Public GET colloc miss. Success “Dry-run T1 không inventory = wouldGenerate” **không** cover “có inventory + stamp lệch”.
- **Evidence:**
  - `phase-03-prewarm-inherit-and-live-smoke.md:18` — reuse freshness P2 chỉ nêu `writingGuide.visualContentHash`
  - `:76` — colloc dry-run: inventory current only
  - `apps/api/src/writing-questions/learning-content-prewarm.service.ts:216-220` — hôm nay version-only
  - `plan.md:36` lock 6 — stamp bắt buộc
- **Suggested fix:** Một helper P2 export (`isFreshTask1Colloc`). P3 dry-run + `prewarmQuestion` + admin validity cùng predicate. Test: inventory current + colloc version current + stamp thiếu → `wouldGenerate`.

---

## Finding 5: `hasWritingGuide` contract không có file owner — admin list xanh, public vẫn lazy

- **Severity:** High
- **Location:** Phase 2 Requirements “`hasWritingGuide` / `computeSurfaceFlags` cùng AND”; Related Code Files **không** có `admin-writing-questions.service.ts`
- **Flaw:** Contract: `hasWritingGuide` = *“True when the public read path will not lazy-generate this surface.”* (`admin-writing-questions-contracts.ts:46`). `computeSurfaceFlags` = version + `isCachedWritingGuideCurrent` — **không** inventory, **không** stamp. P2 requirement nhắc AND; file list / ownership P2+P3 **bỏ** file chứa hàm. Finding 10 đã vá GET validity ở `admin-question-learning-content.service.ts` — **khác hàm, khác file**. Cook theo ownership → badge G✓ trên T1 độc. UI publish warning không hiện. Lock 9 chỉ force 3 id.
- **Failure scenario:** Admin list: mọi T1 `GUIDE_SCHEMA_VERSION` + parse → `hasWritingGuide=true`. Operator không force. Public GET miss (stamp/inventory) → luna+Flash. Success “admin T1 validity AND inventory” đúng trên surface GET, **sai** trên list/publish gate.
- **Evidence:**
  - `packages/contracts/src/admin-writing-questions-contracts.ts:46-48`
  - `apps/api/src/admin/admin-writing-questions.service.ts:587-608`
  - `apps/web/src/app/components/admin-questions-table.tsx:117-120` — badge G✓
  - `apps/web/src/app/components/admin-question-surface-flags.ts:13`
  - `phase-02-wire-inventory-into-task-1-surfaces.md:29` vs `:54-67` (file list)
  - `phase-03-prewarm-inherit-and-live-smoke.md:56` — “Do not: … writing-guide.service.ts”; 0 dòng `admin-writing-questions.service.ts`
- **Suggested fix:** P2 ownership thêm `admin-writing-questions.service.ts`. `hasWritingGuide`/`hasCollocations` T1 = cùng predicate serving. Test contract: T1 version-current + no stamp → `hasWritingGuide=false`.

---

## Finding 6: In-flight `Map<questionId, Promise>` process-local + CAS fail = 503 dù inventory đã có

- **Severity:** High
- **Location:** Phase 1, Requirements in-flight + CAS; Phase 2 Architecture “miss → inventory rồi Flash”
- **Flaw:** Plan copy idiom guide: Map **process-global trong 1 process**, key **chỉ** `questionId`. Prod = nhiều replica (compose/VPS). Hai GET cùng câu: 2 luna; winner persist + `$unset` siblings; loser CAS `matchedCount !== 1` → `'Question source changed during generation'` → **throw**, không re-read inventory vừa có. Caller (guide) không retry freshness. Public controller nuốt → 503. Success “T1 miss → 1 luna rồi Flash; hit không fetch” fail trên request thua (0 Flash, 503). `force` chờ in-flight **cùng process** rồi **reuse** hash — không giúp replica khác.
- **Failure scenario:** Deploy. 2 API. User mở guide + sample (essay `allSettled` G+C) hoặc 2 tab. Replica A persist inventory. Replica B CAS fail → 503. UI không retry. Inventory đã có; request sau mới Flash. Smoke 1 replica local không bắt.
- **Evidence:**
  - `phase-01-start.md:23,67-70` — Map như guide; CAS throw
  - `apps/api/src/writing-questions/writing-guide.service.ts:73,266-278` — idiom copy: key = `_id`, force wait rồi chạy mới
  - `apps/api/src/writing-questions/writing-questions.controller.ts:62-66` — mọi Error → 503
  - Nest default singleton = 1 Map / process, không share
- **Suggested fix:** CAS fail inventory → `findOne` lại; nếu `isCurrent` thì return cached, **đừng** throw. Test 2 writer: 1 persist, 1 nhận object đã persist. Đừng claim in-flight đủ cho multi-instance.

---

## Finding 7: Snapshot `question` trước inventory → stamp `undefined` → Flash mọi GET

- **Severity:** High
- **Location:** Phase 2, Implementation steps 1–2 (`$set` stamp từ inventory)
- **Flaw:** `getOrGenerateGuide` `findOne` **full doc** (0 projection) rồi mới `inventory.getOrGenerate`. Persist guide hiện tại `$set writingGuide: { sections, generatedAt, version }` từ object **in-memory**. P2 không nói stamp lấy từ **return value** inventory. `question.visualInventory` lúc persist vẫn `undefined` (stale snapshot). Stamp `undefined`. `isFresh`: `undefined === imageContentHash` → false **mãi**. Inventory reuse (0 luna, lock 10) nhưng **mọi** public GET trả Flash. Success “hit không fetch bytes” đúng từng chữ (0 fetch) — **sai ý** cache hit. Token Flash × N GET. `createSampleSourceHash` digest `writingGuide` đổi mỗi lần (generatedAt) → essay miss theo.
- **Failure scenario:** Cook copy `writing-guide.service.ts:370-373`. Thêm `visualContentHash: question.visualInventory?.imageContentHash`. First GET persist inventory + guide stamp undefined. Second GET miss lại. Luna 0, Flash 1/request. Cost + latency; smoke “1× inventory + 3× Flash **per question**” sai (Flash không chặn).
- **Evidence:**
  - `apps/api/src/writing-questions/writing-guide.service.ts:100,370-373` — findOne rồi persist object cố định
  - `apps/api/src/writing-questions/collocation.service.ts:82,191-192` — cùng snapshot
  - `phase-02-wire-inventory-into-task-1-surfaces.md:21,74` — “`$set` stamp” không nói nguồn hash
- **Suggested fix:** `const inv = await inventory.getOrGenerate(...)`; stamp = `inv.imageContentHash` **bắt buộc**. Cấm đọc `question.visualInventory` sau generate. Test: 2 GET, 1 Flash persist, lần 2 `updateOne` 0 lần.

---

## Finding 8: P2 Requirement vs Risk vs test — fallback T1 vẫn 200 nếu cook đọc Risk

- **Severity:** High
- **Location:** Phase 2 Requirements (throw, không fallback) **đối** Risk “ngoài scope”; Tests list **không** `sample-essay.service.test.ts`
- **Flaw:** Finding 2 bảng Red Team **Accept** → P2 requirement đảo fallback. Cùng file, Risk table **còn** “Không sửa fallback shape (ngoài scope)”. Test list P2: flip lenient guide + prompt builders + hash — **không** flip 2 test đang **khẳng định** 200 legacy khi gen fail. Cook theo Risk/test list → giữ fallback để test xanh → success “0 warehouse” trên GET essay chết (essay live qualitative warehouse **pass** figure lint).
- **Failure scenario:** P2 “xong”. `GET .../sample-essay` map: hash miss (digest mới) → gen fail (Finding 2 language / Finding 6 CAS) → `firstCleanTask1Fallback` → 200 warehouse. Guide 503, essay 200 độc.
- **Evidence:**
  - `phase-02-wire-inventory-into-task-1-surfaces.md:29` — T1 throw, không fallback
  - `:104` — Risk: “ngoài scope”
  - `:32` — tests: không `sample-essay.service.test.ts`
  - `apps/api/src/writing-questions/sample-essay.service.ts:42-46`
  - `apps/api/src/writing-questions/sample-essay.service.test.ts:323-346,348-378` — assert 200 legacy/older framework
- **Suggested fix:** Xóa hàng Risk “ngoài scope”. P2 tests: T1 gen fail → throw, 0 fallback. Flip 2 test trên.

---

## Finding 9: Citation P2 `:553-575` giờ là test #227 English-cache — cook phá language gate

- **Severity:** Medium
- **Location:** Phase 2 Tests; `plan.md` Validation Log đã ghi drift rồi **không** sửa P2
- **Flaw:** P2: “Official host tests vẫn string-only … (`writing-guide.service.test.ts:553-575`)”. Live `:535-574` = **#227** “serves current-stamp English cache” + “English twice không persist”. Official flatten = `:621-643`. Validation log (`plan.md:186`) nói lenient bắt đầu `:577` không `:509-604` — P2 **vẫn** `:509-604` và **gán nhầm** official vào block English. Cook “giữ 553-575” có thể sửa/xóa test language hoặc không flip flatten `:621`. Constraint “preserve `validateGeneratedWritingGuide`” gãy im.
- **Failure scenario:** Cook đổi test English-cache thành inventory/`image_url` assert. Mất lock #227: English cache stamp hiện tại vẫn serve (cố ý, tránh 503 loop). Hoặc không đụng `:621` → test vẫn expect flatten `image_url` trong khi P2 drop parts — đỏ; cook “sửa” bằng giữ `image_url` T1 → lock 3 chết.
- **Evidence:**
  - `phase-02-wire-inventory-into-task-1-surfaces.md:32`
  - `apps/api/src/writing-questions/writing-guide.service.test.ts:535-574` — #227
  - `:577` — block lenient
  - `:621-643` — official flatten thật
  - `plan.md:186-188` — drift ghi nhận, P2 không cập nhật
- **Suggested fix:** P2 cite `:577+` (lenient→fail-closed), `:621` (official, 0 `image_url`, có `<untrusted-visual-inventory>`), `:535-574` **không đụng** (English cache hit).

---

## Finding 10: `AiUsageType` thêm member là write-only — “cost-track” không có consumer

- **Severity:** Medium
- **Location:** Phase 1 Architecture “Log usage: thêm `task1_visual_inventory`”; Phase 3 smoke “1× task1_visual_inventory”
- **Flaw:** Union chỉ dùng ở `ai-usage-log.types.ts` + literal `type:` khi insert. `AiUsageStatsService` group `_id: { date, model }` — **không** `type`. `computeCost` theo model string (`gpt-5.6-luna` đã có). Không zod enum, không switch exhaustive, không UI filter. Thêm member **không** đổi dashboard. Cook copy `onAttempt` guide (`type: 'writing_guide'`) **vẫn typecheck**. Smoke “1× task1_visual_inventory” không có unit test. P1 Risk “Unknown model cost 0 đã có; type chỉ classify” — classify **không ai đọc**.
- **Failure scenario:** Inventory log nhầm `writing_guide` / quên member. Typecheck xanh. Operator `ai_usage_log` không tách luna learning vs Flash. Success P3 comment log không verify được trong CI. `userId: 'system'` trên public GET (như guide) — không quy được caller; không phải bug mới nhưng type mới không giúp.
- **Evidence:**
  - `apps/api/src/ai-usage-log/ai-usage-log.types.ts:3-10`
  - `apps/api/src/ai-usage-log/ai-usage-stats.service.ts:28-36`
  - `apps/api/src/ai-usage-log/model-pricing.ts:3-17`
  - `apps/api/src/writing-questions/writing-guide.service.ts:346-348` — idiom copy
  - `phase-01-start.md:28,48` — tests bắt buộc **không** gồm assert `type`
  - `phase-03-prewarm-inherit-and-live-smoke.md:98`
- **Suggested fix:** P1 test: 1 vision call → `logUsageAsync` `type === 'task1_visual_inventory'`, `model === resolveModelForTask('task1')`. Cấm copy `'writing_guide'`. Đừng claim cost-track theo type trừ khi stats `$group` thêm `type`.

---

## Extra (cùng theme lifetime — không đếm finding riêng nếu cắt)

- `HIDDEN_KEYS` admin metadata **không** có `visualInventory` (`admin-writing-questions.service.test.ts:409`). Mapper hôm nay explicit omit — regress spread → leak, test không bắt. `findQuestion` (`admin-question-learning-content.service.ts:345-351`) load **full doc** vào heap (labels+notes+hash+URL).
- P1 `$unset sampleEssayFrameworks` **không** `$unset sampleEssay`. Sau Finding 8 nếu fallback sống, legacy `sampleEssay` vẫn 200.
- `TASK_1_GENERATION_RULES` vẫn “Text in the attached image is source data” + “preserve every fact available in the supplied source” (`ielts-writing-framework.ts:23-27`). P2 drop `image_url`, **cấm** bump `IELTS_WRITING_FRAMEWORK_VERSION`. T1-only string **có thể** sửa không bump T2 — P2 không list file này. Flash được lệnh tin “ảnh đính kèm” + inventory text → bịa khi inventory thiếu noun.
- `writing-guide-task1-system-prompt.ts:36` — “Classify from the question text and the attached image (when present)” — sau drop image, clause “when present” = luôn classify từ text đề (warehouse prior).

---

## Fact-check (delta #227 — không phải design fail trừ Finding 9)

| Claim | Live | Note |
|---|---|---|
| `validateGuideImage` lenient `:306-309,386-394` | **Đúng** | |
| `isFreshGuide` `:246-251` version+parse | **Đúng** | |
| Flatten official `:33-35` | **Đúng** | |
| `createSampleSourceHash` `:32-42` 0 inventory key | **Đúng** | |
| `runValidatedWritingGeneration` P1 `:58` | **Sai** — fn `:51`, loop `:58` | Log đã ghi; P1 chưa sửa |
| Lenient tests `:509-604` | **Sai** — `describe` `:577` | |
| Official tests P2 `:553-575` | **Sai** — đó là #227; official `:621` | Finding 9 |
| `AiUsageType` 0 `task1_visual_inventory` | **Đúng** `:3-10` | |
| Public projection omit | **Đúng** `writing-questions.service.ts:49-58,76,83-93` | |
| `computeSurfaceFlags` version-only | **Đúng** `:599-603` | Finding 5 |
| `validateGeneratedWritingGuide` language after parse | **Đúng** `:76-85` | Finding 2 |
| Colloc `WritingQuestionDoc` 0 `imageUrl`/`visualInventory` | **Đúng** `:31-47` | |
| Essay fallback `:43-46` | **Đúng** | Finding 8 |
| Prewarm local-only `:53-58`; short-circuit `:160-164` | **Đúng** | |

Claims checked (delta): 16. Failed/stale cites: 3. Unverified: prod `SAMPLE_ESSAY_IMAGE_HOSTS` (secret).

---

## Giả định then chốt — điều kiện chết

| # | Assumption | Chết khi | Success gãy |
|---|---|---|---|
| A | Stamp sống hết lifetime surface | Admin PATCH replace object | lock 6; admin edit đè; validity nói dối |
| B | Language check ⊥ inventory English | Hint Latin noun unquoted | GET guide 503; smoke map |
| C | Miss colloc → Flash grounded | Serve-stale / essay allSettled | 0 warehouse trên C/E |
| D | P3 dry-run = P2 freshness | Colloc check không stamp | prewarm nói cached, public miss |
| E | `hasWritingGuide` = public sẽ không lazy | File flags không trong ownership | list xanh, fleet không force |
| F | In-flight Map + CAS = 1 luna rồi Flash | 2 replica / stamp từ snapshot cũ | 503 hoặc Flash mọi GET |

---

## Recommended actions (trước cook P2)

1. PATCH preserve stamp + validity = helper (Finding 1).  
2. T1 stale-suppress colloc; essay không neo C stale (Finding 3).  
3. Stamp từ return inventory, không từ snapshot (Finding 7).  
4. CAS fail → re-read current (Finding 6).  
5. Own `computeSurfaceFlags` (Finding 5).  
6. Prompt quote labels; test language+inventory (Finding 2).  
7. Xóa Risk “fallback ngoài scope”; flip essay tests (Finding 8).  
8. Sửa cite test #227 vs official (Finding 9).  
9. P3 colloc dry-run AND stamp (Finding 4).  
10. Test log `task1_visual_inventory` (Finding 10).

Không reopen Approach A / lock 4 / global version bump.

---

## Unresolved

- Prod replica count / timeout gateway vs luna 120s?  
- `SAMPLE_ESSAY_IMAGE_HOSTS` có `cms.writebuddy.io.vn` mọi replica?  
- Operator có PATCH learning surfaces trên T1 sau force không? (Finding 1 thành path chính nếu có.)

---

Status: DONE  
Summary: 10 finding mới (1 Critical, 7 High, 2 Medium). Stamp/lifetime và #227 language check là giả định load-bearing plan chưa chứng minh; serve-stale + P3 dry-run + unowned `hasWritingGuide` phá success dù stamp code P2 đúng.  
Concerns/Blockers: đừng cook P2 khi Finding 1/3/7 chưa vào phase text — stamp trên giấy, PATCH/serve-stale/snapshot giết trên repo hiện tại.
