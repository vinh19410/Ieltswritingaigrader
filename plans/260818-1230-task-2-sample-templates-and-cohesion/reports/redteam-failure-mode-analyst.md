# Red-team: Failure Mode Analyst — Task 2 sample templates + cohesion

Date: 2026-08-18  
Lens: Murphy (cache, lazy regen storm, 503, version-bump side effects, race, rollback)  
Roles: Fact Checker + Contract Verifier  
Plan: `plans/260818-1230-task-2-sample-templates-and-cohesion/`  
Code vs plan. Không lint/build/test.

## Verdict

**HOLD cook.** Lock 6 bump `IELTS_WRITING_FRAMEWORK_VERSION` + cấm sửa GET path = fleet miss T1+T2 không van. Public GET fail → T2 **200 legacy** (feature chết im). Smoke phase 3 không phân biệt gen mới vs fallback. Selector `\breason[s]?\b` dính stem IELTS chuẩn. Prompt 2-ý/body vs 1-ý/body tự bắn `word_over_max` → 1 repair → legacy.

Không GO cho đến khi: (a) T2-only invalidation hoặc accept T1 regen **có** cap + canary, (b) smoke bắt `generatedAt` sau deploy / cấm coi 200=success, (c) regex `reason` không nuốt "Give reasons for your answer", (d) override thật sự xóa "exactly 2 distinct main ideas" khỏi system prompt one-sided.

---

## Fact check (plan claim → code)

| Claim | Verdict | Evidence |
|---|---|---|
| Version hiện `2026-08-16-v1` | Đúng | `ielts-writing-framework.ts:3` |
| `GUIDE_SCHEMA_VERSION` độc lập, cùng string | Đúng | `writing-question-contracts.ts:62` |
| Hash **không** chứa prompt text (`sample-source-identity.ts:32-42`) | **Sai như viết** | `:37` hash `prompt` đề. Đúng: hash **không** chứa text `buildSampleEssayMessages` |
| GET → `currentEntry` → `generateOnDemand` → key version | Đúng | `sample-essay.service.ts:35-41` |
| Bump = mọi GET miss, kể cả T1 | Đúng. Plan "chấp nhận" không van | cùng const, T1+T2 |
| In-flight dedupe | Đúng, **process-local**, 0 p-limit public | `sample-essay-framework.service.ts:49,93-107` |
| T2 fail → legacy | Đúng | `sample-essay.service.ts:48-59` |
| T1 fail → fallback version khác nếu overview sạch | Đúng | `:43-46,64-76` |
| 1 repair rồi throw | Đúng | `validated-writing-generation.ts:58-99` |
| `TASK_2_GENERATION_RULES` ignore `type` | Đúng | `ielts-writing-framework.ts:33-34` |
| Test pin literal `2026-08-16-v1` trong `apps/api` | **Sai** | Grep `apps/**/*.ts`: chỉ const. Test import symbol |
| ANCHORING `:72-76`, GET floor `:81-85` | Đúng | khớp file |
| 10 `TASK2_ESSAY_TYPES` | Đúng | `grading-contracts.ts:26-37` |
| Fleet ~762 published | Đúng (dev DB 2026-08-16) | `docs/journals/260816-prewarm-learning-content-cli.md:27` |
| Single API replica | Đúng hôm nay | `deployment-guide.md:215`, `crawl-writing-questions.scheduler.ts:15-17` |
| Rewrite cache miss khi bump | **Không** — `rewriteFrameworkVersion` ghi stamp, `resolveGradingRewriteCache` không đọc | `grading-rewrite-cache.ts:23-94` |

---

## Finding 1: Bump 1 const = storm T1+T2, 0 semaphore, prefetch tự bắn

- **Severity:** Critical
- **Location:** Lock 6 `plan.md:38`; phase-02 `:69-70,61` (cấm sửa GET); `ielts-writing-framework.ts:3`; `sample-essay.service.ts:35-41`; `sample-essay-framework.service.ts:49,93-107`; `EssaySubmission.tsx:147-150`; `app.module.ts:41-46`; `learning-content-prewarm.service.ts:241` (p-limit **chỉ** prewarm)
- **Flaw:** `IELTS_WRITING_FRAMEWORK_VERSION` là map key chung T1+T2. Bump `2026-08-18-v1` → `currentEntry` miss mọi published. Public `generateOnDemand` không p-limit; inFlight chỉ gộp **cùng** `questionId:version` trong 1 process. Submit page prefetch sample dù user chưa bật sample (`enableSampleMode` default true). Nest throttle 60 req/phút/IP — không cap concurrency, không quota user cho GET này. Plan cấm prewarm fleet **và** cấm sửa GET → không chỗ gắn van.
- **Failure scenario:** Deploy. N học viên mở `/submit/:id` (T1 hoặc T2). Mỗi prefetch = 1–2 completion (initial+repair), guide fail-closed nếu thiếu. ~762 câu, T1 cũng trả tiền dù hunk T2-only. DeepSeek/Flash 429/503 (đã thấy trên prewarm `plans/reports/prewarm-learning-content-20260816-142550.md`). Event loop đầy request 20–60s. Caddy/client timeout. User thấy toast lỗi hoặc bài cũ (Finding 2).
- **Evidence:** `sample-essay.service.ts:35-41`; `sample-essay-framework.service.ts:93-107`; `EssaySubmission.tsx:147-150`; `plan.md:38`; `phase-02-wire-sample-prompt-and-bump-version.md:61,69-70`
- **Suggested fix:** Tách key sample T2 (`SAMPLE_ESSAY_T2_VERSION`) **hoặc** canary + p-limit global trên `enqueueGeneration` + tắt prefetch lần miss đầu (chỉ fetch khi user bật sample). Nếu giữ bump chung: runbook bắt buộc prewarm `--task task1` **trước** mở traffic, dù lock 6 cấm fleet T2. Đừng ship bump trần.

## Finding 2: T2 gen fail = 200 legacy — success criteria tự lừa

- **Severity:** Critical
- **Location:** `sample-essay.service.ts:48-59,78-91`; phase-03 smoke bước 1 `:47`; success `plan.md:65`; phase-02 cấm sửa GET `:61`
- **Flaw:** Miss version → `generateOnDemand` throw (provider, `word_over_max` sau 1 repair, CAS, guide dep) → T2 serve `question.sampleEssay` nếu normalize 4 id. HTTP 200. Response **không** có version. `currentEntry` không ghi miss. Lần GET sau miss lại, trả tiền lần nữa, lại legacy. Cache mới không bao giờ ấm nếu gen cứ fail. Phase 3: "GET → miss → 200 4 section" = pass trên legacy. Test hiện lock đúng hành vi này (`sample-essay.service.test.ts:104-126,380-398`).
- **Failure scenario:** Storm Finding 1 hoặc overflow Finding 4. Học viên bật sample, nhận essay pre-framework (generic, stem máy móc). Changelog tuyên bố type-aware+CC. Smoke 6 họ "200" → ship. Fleet T2 sống trên bài 2026-06.
- **Evidence:** `sample-essay.service.ts:48-59`; `phase-03-lock-tests-and-smoke-runbook.md:47`; `sample-essay.service.test.ts:104-126`
- **Suggested fix:** Smoke **bắt** `generatedAt >= deployTime` và cấm match legacy timestamp. Prod: miss version + gen fail → 503 (như T1 không clean fallback), **hoặc** re-read `currentEntry` rồi mới legacy. Log `served=legacy|generated`. Đừng coi 200 là "gen mới".

## Finding 3: T1 fallback sau bump hoàn tác 1218 + 503 overview bẩn

- **Severity:** High
- **Location:** `sample-essay.service.ts:43-46,64-76`; phase-02 risk "Bump regen T1 / Expected" `:92`; 1218 lock 6 cấm bump; 1230 blockedBy 1218
- **Flaw:** `firstCleanTask1Fallback` bỏ qua **đúng** version đang chạy, lấy entry version cũ nếu overview không số. Sau bump, key `2026-08-16-v1` vẫn nằm. Gen mới fail (quota, ảnh, inventory 1218 fail-closed, 503) → serve T1 **cũ**. 1218 grounded inventory trên key mới chưa persist; user nhận essay pre-ground (warehouse/kiln). Overview bẩn → throw → controller 503 (`writing-questions.controller.ts:94-98`). Plan "0 đổi hard limit T1" ≠ 0 đổi hành vi T1.
- **Failure scenario:** 1230 cook trước 1218 P2 (phase-02 step 1 chỉ "confirm", không gate). T1 regen ungrounded, persist `2026-08-18-v1`. 1218 **không được** bump → T1 độc persist mãi. Hoặc 1218 đã land, vision flake lúc storm → fallback `2026-08-16-v1` ungrounded. Học viên T1 thấy 503 hàng loạt nếu old overview còn số.
- **Evidence:** `sample-essay.service.ts:64-76`; `phase-02-wire-sample-prompt-and-bump-version.md:61,92`; `plans/260818-1218-task-1-image-grounded-learning-content/plan.md:34,46`
- **Suggested fix:** Cook 1218 xong **và** prewarm T1 key mới trước mở 1230. Fallback T1 sau bump: chỉ serve old nếu `visualInventory` match (1218) — đòi sửa GET, plan đang cấm. Không thì **không** bump cho đến khi T1 key mới ấm.

## Finding 4: System prompt tự mâu thuẫn → `word_over_max` → 1 repair → legacy

- **Severity:** High
- **Location:** `ielts-writing-framework.ts:8,85`; `sample-essay-prompt-builder.ts:40,59`; phase-02 `:27,38,68` ("thêm 1 dòng"); lock 9 `plan.md:40` (cấm sửa `TASK_2_GENERATION_RULES`); validator `:83-87,115-118`; `validated-writing-generation.ts:58-99`
- **Flaw:** Mọi sample T2 vẫn nhúng `buildGenerationRules` = "each body … develop **exactly 2 distinct main ideas**" + user "two developed body ideas" + hard 250–300 / body 4–7 câu + ≥6 colloc + ≥3 cohesion. Phase-02 one-sided: **thêm** dòng 1 ý/body, không xóa rule 2 ý. Researcher-02 đã ghi 4 ý + stem + colloc >300. Repair `word_over_max` = "keeping two body ideas" — không nói 1 ý/body. 1 repair rồi throw. Validator cố ý 4–7 câu để **chặn** single-claim body (`structure-validator.ts:115-117`).
- **Failure scenario:** Họ lớn nhất (`agree or disagree` / `opinion` / positive-negative, default one-sided). Model theo rubric 2 ý/body + concession/additive → >300. Repair cắt hoặc nhồi lại 2 ý. Fail → Finding 2. Sample "template" không bao giờ persist. Test phase 3 chỉ lock **prompt string**, 0 live model — CI xanh.
- **Evidence:** `ielts-writing-framework.ts:8,85`; `sample-essay-prompt-builder.ts:40`; `phase-02-wire-sample-prompt-and-bump-version.md:27,68`; `ielts-writing-structure-validator.ts:115-118`
- **Suggested fix:** One-sided: **strip** câu "exactly 2 distinct main ideas" khỏi system (replace, không append). Repair `word_over_max` theo `ideasPerBody`. Nới prompt 4–7 → "4–6" khi 1 ý. Giữ lock 9 trên `TASK_2_GENERATION_RULES` **chỉ** nếu sample không gọi nguyên block đó.

## Finding 5: `\breason[s]?\b` = mọi đề "Give reasons for your answer"

- **Severity:** High
- **Location:** phase-01 bảng keyword `:47`; quyết định bước 3–4 `:56-57`; test matrix `:72` (không case "Give reasons"); researcher-02 còn rộng hơn (`why does`, `attributed`)
- **Flaw:** Stem Cambridge/IELTS chuẩn: "Give reasons for your answer and include any relevant examples from your own knowledge or experience." `CAUSE` true gần như mọi T2. Bước 3 `(PROBLEM ∧ SOLUTION ∧ ¬CAUSE)` chết — mistag opinion thật ra problem-solution không bao giờ vào `problem-solution`. Bước 4 (`causes, problems and solutions` / `two-part`): `CAUSE` luôn bật → `CAUSE∧SOLUTION` thắng `problem-solution` và `cause-effect`. Risk table phase-01 chỉ nói "the reason is" trên opinion và "thu hẹp nếu test fail" — test không cover stem chuẩn.
- **Failure scenario:** Two-part "What problems… what solutions? Give reasons…" → `cause-solution`. Sample bịa causes, bỏ problems. Guide 2 ý problem/solution → ROLE mismatch → fallback (Finding 8) hoặc bịa policy. Keyword "thắng mistag" trong success criteria **làm ngược**.
- **Evidence:** `phase-01-start.md:47,56-57,72`; `grading-contracts.ts:26-37`; researcher-02 `:93-110`
- **Suggested fix:** `CAUSE` chỉ khi `type` ∈ {`two-part question`,`causes, problems and solutions`} **và** token không phải cụm `give reasons` / `reasons for your answer`. Thêm 1 hàng test: opinion + "Give reasons for your answer" → vẫn `agree-disagree-one-sided`; two-part problem+solution+give reasons → `problem-solution`.

## Finding 6: 1204 force c2 + bump cùng cửa sổ = double-pay; cook lệch thứ tự = T1 độc

- **Severity:** High
- **Location:** `plan.md:48-49`; phase-02 `:21,65,93`; 1204 phase-3 force `6a156b2648e1713b2ca370c2`; hash `sample-source-identity.ts:39` (`writingGuideDigest`)
- **Flaw:** `blockedBy` 1204+1218 ghi trên giấy. Phase-02 step 1 = "Confirm 1218 P2 đã land" — không SHA gate. 1204 force đổi `writingGuide` → hash miss **kể cả** đã có entry version mới → `$unset` same-version (`sample-essay-framework.service.ts:171-176`) → trả tiền essay lần 2. Bump + force cùng ngày = T1 c2 gen 2–3 lần. 1230 trước 1218: essay T1 mới persist ungrounded; 1218 lock 6 cấm bump → hết cần invalidation.
- **Failure scenario:** Hai PR land gần nhau trên `develop` auto-deploy. Traffic giữa hai SHA. Hash miss + version miss chồng. Quota Flash cháy. Finding 1+2.
- **Evidence:** `plan.md:48-49`; `phase-02-wire-sample-prompt-and-bump-version.md:65,93`; `sample-essay-framework.service.ts:171-176`; `sample-source-identity.ts:32-42`
- **Suggested fix:** Merge order cứng: 1204 P1+force c2 → 1218 P2 + T1 ấm → 1230 bump. Một SHA bump không đi nếu `git merge-base --is-ancestor` 1218/1204 fail. Changelog ghi cửa sổ cấm force guide.

## Finding 7: Phase-02 nói sai hash; cook có thể "không bump" hoặc grep test sai

- **Severity:** Medium
- **Location:** phase-02 `:19,60`; `sample-source-identity.ts:32-42`; researcher-01 `:183` (đúng: generation prompt không trong hash)
- **Flaw:** "Hash **không** chứa prompt text" + cite `:32-42` — file đó **có** `prompt: normalizeText(input.prompt)`. Đổi đề → miss. Đổi `buildSampleEssayMessages` → **không** miss (cần bump — kết luận đúng, tiền đề sai). "Modify tests pin version string nếu có (grep `2026-08-16-v1` trong `apps/api`)" — literal chỉ ở const; test dùng import. Cook grep docs/`plans` rối. Rollback: binary cũ đọc `2026-08-16-v1` (tốt, `deployment-guide.md:200`). Plan không ghi: restart giữa storm drop `inFlight` → request đang gen 503/legacy; retry trùng inFlight mới.
- **Failure scenario:** Reviewer sau tin hash không có question prompt, đổi type/prompt importer, tưởng cache ổn. Hoặc cook thấy "hash không chứa prompt" → skip bump → fleet cũ serve mãi, success `plan.md:65` fail im.
- **Evidence:** `phase-02-wire-sample-prompt-and-bump-version.md:19,60`; `sample-source-identity.ts:36-37`; `ielts-writing-framework.ts:3`
- **Suggested fix:** Sửa câu: "hash không chứa **generation-prompt / ANCHORING**; có `question.prompt`." Test bump = đổi const, không hardcode. Rollback 5 dòng trong phase-02.

## Finding 8: Fallback "không bịa" không enforce; `requiredCohesionFns` one-sided < 3

- **Severity:** Medium
- **Location:** phase-02 ANCHORING ROLE `:48`; lock 4 `plan.md:36`; phase-01 `:61` + architecture `:36`; phase-03 smoke `:49` (chỉ cause/solution); guide Body 2 favored `writing-guide-prompt-builder.ts` (researcher-01 `:205`)
- **Flaw:** Guide T2 mặc định Body 2 = phía ủng hộ, 1–2 ý, **không** other-view. Selector `discussion` / `discuss both` → `discuss-both` + counter=true. ROLE: gán 2 cluster guide; mismatch → "fallback 2-body, do not invent". Model vẫn thấy `TEMPLATE: discuss-both` + `concession`. 0 lint (lock 7). Smoke không đọc discussion+guide one-sided. `requiredCohesionFns`: luôn `reference` + "thêm additive" + concession/contrast chỉ discuss/balanced + result chỉ cause/PS/CE. One-sided / adv-disadv / report / two-part-generic = **2** function. Spec "Minimum 3" + phase-02 "≥3 cohesion function" không đóng.
- **Failure scenario:** Discussion mistag hoặc đúng `discussion` + guide 2 ý cùng phía. Sample bịa view kia (policy mới) hoặc 2 đoạn favored gắn nhãn discuss-both. One-sided prompt thiếu function thứ 3 → cook bịa `concession` vào one-sided (phá lock 5) hoặc test phase-2 fail.
- **Evidence:** `plan.md:36,40`; `phase-01-start.md:36,61`; `phase-02-wire-sample-prompt-and-bump-version.md:48`; `phase-03-lock-tests-and-smoke-runbook.md:35,49`
- **Suggested fix:** Guide 2 ý cùng role → **cấm** ghi `discuss-both` trong system; dùng `agree-disagree-one-sided` hoặc template `guide-fallback`. Test: discussion + guide 2 favored, system không `other-view` bắt buộc. Chốt function thứ 3 one-sided (`result` hoặc `contrast`), đừng để cook đoán.

---

## Scout (edge GET path)

```
GET /writing-questions/:id/sample-essay
  controller:86-99 → 404 null / 503 throw
  service:26 find published
  version = IELTS_WRITING_FRAMEWORK_VERSION          :35
  currentEntry = frameworks[version] + hash + normalize-only  :78-91
  miss → generateOnDemand(id, version)               :41
    inFlight[id:version]  (1 process, 0 p-limit)
    guide fail-closed; colloc lenient
    parse + colloc≥3 + 1 repair
    CAS persist frameworks[version]
    CAS miss → throw "Question source changed"
  catch T1 → firstCleanTask1Fallback (other versions / legacy, figure-clean)
  catch T2 → legacy sampleEssay nếu 4-part
```

Prefetch: `EssaySubmission.tsx:147-150`. Client abort **không** hủy gen server.

---

## Contract holes (verifier)

- Public `SampleEssayResponse` không version / `servedFrom` — không quan sát freshness.
- `buildGenerationRules('task2', type)` bỏ `type` — selector sống song song, 2 nguồn sự thật.
- Lock 9 + phase-02 "override" không specify replace vs append.
- Phase-01 min 3 cohesion vs bảng function không đủ 3 cho one-sided.
- Phase-03 T1 "không TEMPLATE/FORBIDDEN" — đúng nếu hunk T2-only; bump vẫn đổi **cache** T1.

---

## Plan tasks

| Phase | Claim complete? | Note |
|---|---|---|
| 1 Selector | Spec chưa cook | Regex `reason` block. Test matrix thiếu stem chuẩn |
| 2 Wire + bump | Chưa | Bump không van = blocker. Hash claim sai |
| 3 Tests + smoke | Chưa | Smoke 200 ≠ gen mới. 0 load/503 |

Next (nếu vẫn muốn sample-only): sửa Finding 5+4+8 trong phase 1–2; thêm van storm hoặc T2-only key; smoke `generatedAt`; không bump cho đến 1204 force + 1218 T1 ấm.

---

## Unresolved

- Số published T1 vs T2 prod **hôm nay** (762 = dev 2026-08-16).
- DeepSeek Flash RPM/TPM prod.
- Caddy/proxy timeout vs 2-attempt gen.
- `report` T2 có hàng prod không (plan đoán không).

---

```
Status: DONE
Summary: Plan bump version chung T1+T2 + cấm sửa GET + smoke 200 = storm 503 và T2 200-legacy im. Selector reason + prompt 2-ý/body tự bắn gen fail. HOLD cook.
Concerns/Blockers: Finding 1–2 Critical; 3–6 High. Không cook phase 2 bump cho đến van storm + smoke phân biệt legacy + regex reason + override 1-ý thật sự xóa rule 2-ý.
```
