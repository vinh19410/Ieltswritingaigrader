# Red-team: Failure Mode Analyst — Task 1 image-grounded (post-#227)

**Date:** 2026-08-18  
**Lens:** Murphy — race, data loss, recovery, deploy, rollback. Fact Checker + Contract Verifier + Flow Tracer.  
**Target:** `plans/260818-1218-task-1-image-grounded-learning-content/` (plan.md + P1/P2/P3).  
**Baseline:** PR #227 merged. `validateGeneratedWritingGuide` language-check after parse. Không sửa plan.

Không re-litigate lock 1–10 trừ khi có file:line mới chứng lock gãy. Không lặp bảng Red Team (presence-only, essay fallback, CAS hash===live, watermark, T2 `'absent'`, path hash).

Traced: public GET G/C/E → generate → persist; prewarm apply short-circuit vs `getOrGenerate*`; inventory CAS + `$unset` siblings; admin force G→C→E.

---

## Finding 1: `$unset` C rồi Flash fail → serve-stale **in-memory** warehouse; essay neo C độc

- **Severity:** Critical
- **Location:** Phase 1, persist `$unset` siblings; Phase 2, colloc generate + essay deps
- **Flaw:** Lock 6 `$unset` G/C/E khi persist inventory **trước** Flash. Colloc public catch không re-read Mongo — serve `question.collocationSuggestions` từ `findOne` đầu request. Essay `generateOnDemand` strip `force`, `allSettled` C, re-read; nếu C Flash fail mà Mongo chưa `$unset` (inventory reuse) thì essay neo C warehouse. P2 chỉ cấm essay **fallback** khi throw — không cấm essay **200** với C độc.
- **Failure scenario:** Deploy. Live map còn colloc warehouse, version `2026-08-15-v1`, không stamp. User GET colloc (hoặc GET essay kéo C). Freshness miss. `inventory.getOrGenerate` first-write `$unset` C trên Mongo. Flash C timeout/JSON fail. Catch lấy groups từ object in-memory (vẫn warehouse) → HTTP 200 độc. Essay path: C không throw → re-read; nếu inventory **reuse** (không `$unset`) Mongo vẫn C cũ không stamp → essay persist neo warehouse + inventory text. Success “0 warehouse” chết trên đúng GET public. Lần GET sau: C unset hoặc stamp miss → lặp.
- **Evidence:**
  - `collocation.service.ts:82-99` findOne rồi miss → `generateAndPersistSuggestions`
  - `collocation.service.ts:184-217` try Flash; catch `stale = question.collocationSuggestions` (in-memory), không `findOne` lại
  - `phase-01-start.md:24,70` persist inventory mới `$unset` `collocationSuggestions` **trước** surface Flash
  - `phase-02` step 3: gọi inventory cạnh `generateWithAI` (nằm trong try)
  - `sample-essay-framework.service.ts:191-213` strip force; C reject chỉ warn; re-read lấy C Mongo
  - `phase-02:28` chỉ cấm `firstCleanTask1Fallback`; không đụng serve-stale
- **Suggested fix:** T1 inventory throw / stamp miss: **không** serve-stale. Catch re-read; C đã `$unset` thì throw. Gọi `inventory.getOrGenerate` **trước** try/catch. Essay T1: C miss/stale/no-stamp → throw, đừng neo C độc.

---

## Finding 2: Inventory `$unset` G **trước** Flash + #227 `not_vietnamese` = xóa cache, 503 loop

- **Severity:** High
- **Location:** Phase 1 `$unset`; Phase 2 generate sau inventory; #227 generate-path
- **Flaw:** #227 cố ý: read-path **không** language-check — English cache version-current vẫn HIT để tránh 503 loop (`writing-guide-model-output.ts:73-75` + test `:534`). P2 stamp-miss biến cache đó thành miss. P1 `$unset writingGuide` khi first-write inventory **trước** Flash. Flash fail (`not_vietnamese` 2 lần, provider, timeout) → G đã bị xóa, không persist mới. Retry: inventory reuse, Flash lại fail → 503 mãi, mất cả guide tiếng Việt độc (vẫn dạy được). Stamp gate đã chặn C1 (thiếu stamp = miss) — `$unset` trước Flash **không** cần cho invariant, chỉ phá recovery.
- **Failure scenario:** T1 có guide VI hoặc English, version current, không inventory. GET guide → luna persist inventory + `$unset` G → Flash English/timeout → `validateGeneratedWritingGuide` fail (`:76-84`) → throw, 0 `$set` guide (`writing-guide.service.ts:370-377` chỉ sau validate). User 503. Cache cũ gone. Test `#227` “serves a current-stamp English cache without writing” (`writing-guide.service.test.ts:534-555`) đỏ sau P2. Cook “fix” bằng cách gắn stamp+inventory giả vào fixture English → lock phục vụ guide English độc khi stamp khớp — ngược goal.
- **Evidence:**
  - `writing-guide-model-output.ts:73-75,97-104` language chỉ generate; `isCachedWritingGuideCurrent` = parse only
  - `writing-guide.service.test.ts:510-555,557-574` English HIT; generate English 2 lần không persist
  - `writing-guide.service.ts:246-251,366-377` isFresh version+parse; persist sau validate
  - `phase-01-start.md:24,70` `$unset` G cùng persist inventory
  - `phase-02` Related tests: flip `:509-604` — đó **không** còn block lenient (xem Finding 6)
- **Suggested fix:** `$unset` siblings **sau** Flash surface đầu persist OK — hoặc bỏ `$unset` (stamp miss đủ). P2: đổi test English T1 thành miss→generate; **cấm** gắn stamp giả vào fixture English. T2 English HIT giữ.

---

## Finding 3: Admin PATCH G/C drop `visualContentHash` → public lazy-gen đè sửa tay

- **Severity:** High
- **Location:** Phase 2, “admin validity AND stamp”; không đụng PATCH persist
- **Flaw:** P2 bắt GET validity cần stamp. `updateWritingGuide` / `updateCollocations` `$set` **cả object** `{ sections/groups, generatedAt, version }` — không copy stamp. Response hardcode `validity: 'current'`. Public `isFreshGuide` stamp lệch/undefined → miss → Flash đè admin edit. Test PATCH assert `validity === 'current'` sau replace — cook giữ test = giữ lỗ.
- **Failure scenario:** Operator force G (có stamp). Sửa overview (bỏ noun bịa). PATCH 200 `current`. Student GET guide → stamp mất → inventory reuse + Flash → ghi đè bản sửa. Admin list vẫn xanh nếu `computeSurfaceFlags` quên stamp (Finding 4).
- **Evidence:**
  - `admin-question-learning-content.service.ts:170-189` `$set writingGuide` không stamp; `validity: 'current'`
  - `:220-241` colloc tương tự
  - `:159-167` no-op cũng `validity: 'current'` không check stamp
  - `admin-question-learning-content.service.test.ts:412-416` assert PATCH `current`
  - `phase-02:29,64` chỉ GET validity + “type field only”
- **Suggested fix:** PATCH giữ `visualContentHash` cũ (cùng inventory). T1 thiếu stamp → `validity: 'stale'`, không hardcode `current`. Test: PATCH T1 không xóa stamp; public không regen nếu chỉ sửa chữ.

---

## Finding 4: `computeSurfaceFlags` / `hasWritingGuide` không nằm file P2 — list admin vẫn xanh

- **Severity:** High
- **Location:** Phase 2 Requirements vs Related Code Files
- **Flaw:** Requirements: `hasWritingGuide` / `computeSurfaceFlags` AND inventory+stamp. File thật: `admin-writing-questions.service.ts:587-613`. P2 Modify list **không** có file này. `AdminWritingQuestionDocument` (`:75-108`) không có `visualInventory`; flag chỉ version+parse. Contract: `hasWritingGuide` = public **sẽ không** lazy-gen (`admin-writing-questions-contracts.ts:45-46`). Sau lock 6, T1 version-current không stamp **sẽ** lazy-gen (luna+Flash). Badge G✓ → operator không force. Lock 9 chỉ 3 id = đúng kịch bản.
- **Failure scenario:** Admin list toàn T1 published xanh. Public GET từng câu đốt luna. `assertEssayDependenciesCurrent` (`admin-writing-questions.controller.ts:401-409`) đọc `getWritingGuide` (P2 sửa) → E-only Conflict; list vẫn nói “đã có guide”. Split-brain admin.
- **Evidence:**
  - `phase-02:29` đòi AND `computeSurfaceFlags`
  - `phase-02:54-67` Modify: không `admin-writing-questions.service.ts`
  - `admin-writing-questions.service.ts:587-603` `hasWritingGuide` = version + `isCachedWritingGuideCurrent`
  - `admin-writing-questions.service.ts:75-108` type không `visualInventory`
- **Suggested fix:** P2 owns `computeSurfaceFlags` + type `visualInventory?`. T1: AND `isCurrentTask1VisualInventory` + stamp. Test: T1 version-current, no inventory → `hasWritingGuide=false`.

---

## Finding 5: P3 colloc dry-run không AND stamp — dry-run `cached`, apply/serve miss

- **Severity:** High
- **Location:** Phase 3, step 2 colloc dry-run
- **Flaw:** Guide helper P3 (`phase-03:64-71`) AND stamp. Colloc dry-run: “T1 thêm inventory current, **không chỉ** version” — **không** `visualContentHash`. Sau GET guide đầu: inventory current, C version current, C không stamp. Dry-run C = `cached`. Apply `prewarmQuestion` (P2 stamp) = generate. Operator tin dry-run “xong”, không `--apply`. Public C vẫn độc. Test P3 chỉ “T1 không inventory → wouldGenerate”, không “inventory có + stamp lệch”.
- **Failure scenario:** Local dry-run `--task task1` sau 1 lần GET guide trên dev DB (hoặc dump prod). Guide wouldGenerate/cached đúng. Colloc `cached`. Skip apply. Prod/public C stamp miss mãi.
- **Evidence:**
  - `phase-03:76` step 2 — inventory current only
  - `learning-content-prewarm.service.ts:216-220` hôm nay chỉ `COLLOCATION_PROMPT_VERSION`
  - `phase-03:18` essay dựa hash P2; colloc không
  - `phase-03:24` test: thiếu inventory, không stamp mismatch
  - `collocation.service.ts:124-127` `prewarmQuestion` hôm nay version-only; P2 sẽ AND stamp — lệch dry-run
- **Suggested fix:** Dry-run C = cùng predicate serve (`version+parse+inventory+stamp`). Test: inventory current + C version current + no/`wrong` stamp → `wouldGenerate`. Export 1 helper từ P2; đừng copy.

---

## Finding 6: P2 cite test #227 như “lenient / official host” — cook lật nhầm test

- **Severity:** High
- **Location:** Phase 2 Tests; plan.md Validation Log đã ghi drift rồi P2 không sửa
- **Flaw:** P2: flip `'WritingGuideService Task 1 image input (lenient)'` `:509-604`; official host `:553-575`. Sau #227: `:510-575` = English cache vs generate-path. Lenient bắt đầu `:577`. Official flatten `:621-643`. Validation log (`plan.md:184-186`) đã biết `:509-604` sai — P2 vẫn cite cũ. Cook theo P2: sửa/xóa test English HIT hoặc “giữ official `:553-575`” = không đụng flatten thật.
- **Failure scenario:** (a) Test English bị flip thành fail-closed image → mất regression #227. (b) Official flatten test sống, cook nghĩ đã assert “không `image_url`” ở dòng 553. P2 “T2 tests không đổi hành vi” không cứu test T1 English.
- **Evidence:**
  - `phase-02:32` cite `:509-604` và `:553-575`
  - `writing-guide.service.test.ts:517` describe English; `:534` English HIT; `:557` không persist English
  - `:577` describe lenient; `:605` gửi `image_url`; `:621` flatten official
  - `plan.md:184-186` drift ghi `:577` không `:509` — không propagate vào P2
- **Suggested fix:** P2 cite đúng: flip `:577+` lenient; official `:621-643`; English `:534` xử lý theo Finding 2. Re-grep trước cook.

---

## Finding 7: `isCurrent` so URL persist canonical vs `question.imageUrl` thô → Flash mọi GET

- **Severity:** Medium
- **Location:** Phase 1 step 1 `isCurrent`; Phase 2 GET 0 fetch
- **Flaw:** Identity persist `url` = `validateConfiguredMultimodalSource` → `new URL(value).toString()` (hostname lower-case, có thể drop `:443`). `isCurrent`: `inventory.imageUrl` normalize === `question.imageUrl`. CAS filter `imageUrl` của **question** (thô). Nếu so raw !== canonical → `isCurrent` false **mãi**. GET miss (lock 6). `getOrGenerate` re-fetch, hash+version match → reuse 0 luna (P1 reuse). Surface stamp miss hoặc miss vì `!isCurrent` → Flash **mọi** public GET. Không 503 — đốt Flash fleet. P1 test không có “URL khác canonicalize, hash giống → HIT 0 Flash”.
- **Failure scenario:** Admin/CMS lưu `https://CMS.writebuddy.io.vn/...`. Inventory `imageUrl` = `https://cms.writebuddy.io.vn/...`. Mọi GET T1 miss. Luna 0 (reuse). 3 surface Flash lặp. Bill + chậm. Force không chữa (hash current).
- **Evidence:**
  - `multimodal-source-policy.ts:22-38` `url.toString()`
  - `question-visual-content-identity.ts:27-31,72-76` persist `url: canonicalUrl`
  - `phase-01-start.md:65` isCurrent: normalize === `question.imageUrl`
  - `phase-02:22` GET không fetch, chỉ isCurrent
  - `phase-01-start.md:28` tests: không case canonicalize
- **Suggested fix:** isCurrent so `normalize(inventory.imageUrl) === normalize(question.imageUrl)` (cùng `validateConfiguredMultimodalSource`). Persist canonical OK. Test mixed-case host → current, 0 Flash.

---

## Finding 8: plan.md smoke đòi English house/temple; #227 + cap 25 từ đẩy VI — criterion tự mâu thuẫn

- **Severity:** Medium
- **Location:** plan.md Success; Phase 3 smoke; #227 language
- **Flaw:** `plan.md:77` live map **phải** có `house/temple/stadium/toilet/palace/sea`. P3 (`:23,95`) cho “VI equivalents”. Guide T1: mọi hint VI có dấu, ≤25/30 từ, English chỉ trong ngoặc kép (`writing-guide-task1-system-prompt.ts:16-17,33-36`). `checkGuideTeacherLanguage` fail field Latin dài không dấu (`writing-guide-language-check.ts:77-90`). Flash guide đúng contract → “ngôi nhà / đền / SVĐ” không substring `temple`. Operator grep plan.md → fail smoke dù grounded. Grep P3 VI → pass. Hai cửa. P2 không bảo quote label inventory trong hint.
- **Failure scenario:** Luna inventory đúng label English. Guide VI. Colloc/essay có/không English. Smoke theo plan.md fail → `$unset` inventory + force lại (P3 risk) → roulette luna. Hoặc ship khi P3 pass, plan.md criterion đỏ trên giấy.
- **Evidence:**
  - `plan.md:77` English tokens bắt buộc
  - `phase-03:23,95` VI equivalents
  - `writing-guide-task1-system-prompt.ts:16-17,33-36` VI + word cap
  - `writing-guide-language-check.ts:42-50,77-90` t1 fields; Latin ≥8 không dấu fail
- **Suggested fix:** 1 criterion: inventory features chứa label set; surface không denylist warehouse/kiln/…; guide được VI. Smoke đọc `visualInventory` admin/Mongo + 3 GET denylist — đừng grep English trên guide VI.

---

## Flow trace (contract)

| Flow | Plan claim | Code hôm nay | Sau plan (lỗ) |
|---|---|---|---|
| GET guide miss | inventory rồi Flash, persist stamp | `getOrGenerateGuide` → `isFreshGuide` version+parse `:108,246` → lenient image `:306-309` | `$unset` trước Flash (F2); stamp quên → miss vô hạn |
| GET colloc miss | cùng stamp gate | version+parse `:88-96`; serve-stale `:199-214` | F1 in-memory stale sau `$unset` |
| GET essay | T1 không fallback độc | fallback `:43-46`; deps strip force `:191-199` | Fallback P2 xóa; C stale vẫn neo essay (F1) |
| Prewarm apply G | short-circuit sai → P3 sửa stamp | version+parse `:156-165` **không** gọi `isFreshGuide` | Guide helper có stamp; C dry-run không (F5) |
| Inventory CAS | absent OR (hash+generatedAt === start); hash mới `$unset` | chưa có service | `$unset` trước Flash (F1/F2) |
| Admin force G→C→E | 1 luna nếu hash current | mỗi surface `$unset` chính nó; E strip force deps | Đúng 1 luna **nếu** inventory đã current; public GET trước smoke vẫn poison (lock 8, không reopen) |
| Admin PATCH | không nói | drop stamp, `validity: current` | F3 |
| Admin list flags | P2 Requirements AND | `computeSurfaceFlags` version only; file ngoài P2 | F4 |

## Fact-check (post-#227)

| Claim | Result |
|---|---|
| Lenient `writing-guide.service.ts:306-309,386-394` | Đúng |
| `isFreshGuide` `:246-251` version+parse | Đúng |
| Essay fallback `:43-46` | Đúng |
| Flatten `:33-35` | Đúng |
| `createSampleSourceHash` `ielts-writing-framework/sample-source-identity.ts:32-42` không inventory key | Đúng |
| `GUIDE_SCHEMA_VERSION` `2026-08-16-v1` contracts `:62` | Đúng |
| `COLLOCATION_PROMPT_VERSION` `:29` | Đúng |
| `IELTS_WRITING_FRAMEWORK_VERSION` `:3` | Đúng |
| Public projection omit `:49-58,76,83-93` | Đúng |
| Prewarm local-only `:53-58`; short-circuit `:156-165`; dry-run `:201-224` | Đúng |
| Admin GET validity `:92,107` version only | Đúng |
| Colloc doc không `imageUrl` `:31-47` | Đúng |
| `image_url` guide builder `:44-48`; essay `:61-63` | Đúng |
| Essay throw `:215-216` | Đúng |
| `AiUsageType` không `task1_visual_inventory` `:3-10` | Đúng |
| Docs `:320` | Đúng |
| `task1VisualTypeSchema` `:140` | Đúng |
| `createGradingOpenAiClient` `:34-40`; `resolveModelForTask` `:26-32` | Cite P1 `:26-40` gộp 2 symbol — client **không** đọc env |
| `runValidatedWritingGeneration` P1 `:58` | Sai — fn `:51`; `:58` là loop |
| P2 tests `:509-604` / official `:553-575` | **Sai semantic** — Finding 6 |
| P3 command `:101-106` dưới writing-questions | File `apps/api/src/commands/prewarm-learning-content.command.ts:100-108` |
| `#227` `validateGeneratedWritingGuide` language after parse | Đúng `:76-84`. P2 phải giữ. P2 **không** nói test English HIT |

Không reopen: lock 8 public luna; lock 10 watermark; denylist generic; serialize injection.

---

## Scout (edge)

- GET G ∥ C ∥ E: 3 `inFlight` map; inventory map 1 process. 2 replica = 2 luna; CAS generatedAt chặn overwrite; loser 503 tạm.
- Inventory persist `$unset` C giữa essay re-read và persist essay: essay CAS sourceHash có/không C → miss lần sau. Cửa sổ 1 response độc nếu C serve-stale (F1).
- Force G `$unset` guide (`:294-298`) rồi inventory reuse (0 `$unset` C/E): C stamp vẫn match — OK. E hash đổi vì guide digest → miss E. Đúng.
- `prewarm-writing-guide` CLI → `prewarmGuides` dùng `isFreshGuide` (P2). P3 không nhắc. Inherit stamp nếu P2 sửa đúng.
- `WritingGuideService.prewarmQuestion` `:147` nuốt mọi throw → `failed`; inventory có thể đã persist. Retry reuse. OK trừ F2 (G đã `$unset`).

## Recommended (priority)

1. T1 colloc: cấm serve-stale; inventory ngoài try; essay T1 không neo C không stamp.
2. `$unset` siblings sau Flash OK — hoặc dựa stamp, đừng xóa cache trước generate.
3. PATCH giữ stamp; `validity` không hardcode; P2 sửa `computeSurfaceFlags`.
4. P3 dry-run C = stamp helper xuất từ P2.
5. Sửa cite test #227 vs lenient/official; chốt smoke nouns vs VI.

## Unresolved

- Prod `SAMPLE_ESSAY_IMAGE_HOSTS` có `cms.writebuddy.io.vn` mọi replica? (không đọc secret.)
- Bao nhiêu T1 published? Blast F1/F2/F4 chưa đếm.
- User có chấp nhận đổi **timing** `$unset` (sau Flash) không — lock 6 nói `$unset`, không nói “trước Flash”?

---

Status: DONE_WITH_CONCERNS  
Summary: Stamp gate vá C1 trên giấy; `$unset` trước Flash + colloc serve-stale in-memory + #227 wipe cache tạo 200 độc / 503 loop. P2 quên PATCH stamp và file `computeSurfaceFlags`; P3 dry-run C không stamp; cite test P2 trỏ nhầm #227.  
Concerns/Blockers: F1–F4 block cook P2/P3 như viết. Đừng flip test English HIT thành image-lenient.
