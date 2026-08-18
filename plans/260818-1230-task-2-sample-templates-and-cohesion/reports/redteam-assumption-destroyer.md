# Redteam — Assumption Destroyer

Plan: `plans/260818-1230-task-2-sample-templates-and-cohesion/`
Roles: Fact Checker + Contract Verifier
Date: 2026-08-18
Stance: skeptic. Load-bearing assumption gãy → product claim chết. Không khen.

## Fact check (grep-verified)

| Claim trong plan | Verdict |
|---|---|
| `buildGenerationRules` share rewrite + guide; selector không nhét vào đây | **Thiếu caller.** Rewrite `grading-rewrite-prompt-builder.ts:283` + guide T2 `writing-guide-prompt-builder.ts:63` + guide T1 `writing-guide-task1-system-prompt.ts:17` + **sample** `sample-essay-prompt-builder.ts:40` + coaching T1 `ielts-writing-framework.ts:51-52`. Cấm sửa fn = đúng. Inventory lock 2 sót chính file plan sửa. |
| `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-16-v1` | **Đúng** `ielts-writing-framework.ts:3`. Consumer: sample GET key, admin generate, prewarm, evals metadata. **Không** có test `apps/api` pin literal string — test import const. |
| ANCHORING `Develop EXACTLY its two body ideas` | **Đúng** builder `:74`; test `:52`. |
| 1218 lock 6 cấm bump 3 version | **Đúng** `plans/260818-1218-task-1-image-grounded-learning-content/plan.md:34`. 1218 **blocks** 1230 `:46`. |
| Hash không chứa prompt text `:32-42` | **Sai citation.** `createSampleSourceHash` **hash** `prompt` + `type` (`sample-source-identity.ts:35-37`). Cái **không** hash = system prompt / ANCHORING / hard limits. Researcher-01 bảng đúng; phase-02 gộp thành 1 câu sai. Kết luận "phải bump mới invalidate builder" vẫn đúng. |
| GET `:81-85` không floor; đừng thêm parse-on-read | **Lệch tên.** `:81-88` đã parse-on-read (`normalizeSections`). Comment `:84-85` = không floor word/sentence lúc GET. "Đừng thêm parse-on-read" dễ bị cook hiểu là xóa normalize. |
| `TASK2_ESSAY_TYPES` = 10 | **Đúng** `grading-contracts.ts:26-37`. |
| Guide không đụng; Body 2 = favored mọi type | **Đúng** `writing-guide-prompt-builder.ts:80`; `buildTask2System` **không** nhận `type` (`:57-63`). |

---

## Finding 1: Sample-only + guide generic + fallback = template role chết trên đường gen thật

- **Severity:** Critical
- **Location:** Lock 1/4; phase-02 CONTENT/ROLE; researcher-02 #1 khuyến nghị C rồi A
- **Flaw:** Gen essay **bắt** guide (`sample-essay-framework.service.ts:184-201` — guide reject → throw). Guide T2 1 scaffold mọi type; Body 2 luôn `"the side you favor"` (`writing-guide-prompt-builder.ts:80`). Selector gán role causes/solutions/other-view/lighter-side. Lock 4: mismatch → fallback, **cấm bịa** phía thiếu. Hai lệnh cùng system: `TEMPLATE: discuss-both; BODY ROLES: other-view/favored-view` **và** "cannot fill role → 2-body fallback". `usesCounterArgument` có ở phase-01 type, **không** wire vào prompt phase-02. Researcher-02 đã nói A-only = layer 2 đánh layer 1; kongming HOLD guide; plan vẫn success "mọi sample T2 apply template theo đề".
- **Failure scenario:** Deploy. GET discussion / `to what extent` / problem-solution / outweigh. Guide cache (Body 1 = ý 1, Body 2 = favored, 1 idea/body). Selector balanced hoặc discuss-both. Model (a) bịa view kia/policy → phá lock 4 + CONTENT "Do not invent a third idea, counter, or policy", hoặc (b) fallback 2 ý guide → TEMPLATE dòng trên là noise. Keyword thắng mistag `discuss both` trên `opinion` vô nghĩa: guide vẫn shape opinion. Phase-03 test chỉ assert token trong system, không assert output role. Success criteria plan.md "template theo đề" fail im.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:184-201`; `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:57-80`; `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:33-34` (lock 1, 4); `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-02-wire-sample-prompt-and-bump-version.md:45-48`; `plans/260818-1230-task-2-sample-templates-and-cohesion/research/researcher-02-task2-sample-templates-cohesion.md:181-195`
- **Suggested fix:** Hoặc (1) ticket guide role-aware **cùng cửa sổ** (researcher C) trước bump, selector share 1 module; hoặc (2) bỏ claim "template theo đề", success = cohesion+forbid+1-ý §6 only, ROLE chỉ advisory khi guide đã khớp. Đừng ship cả hai lệnh xung đột.

---

## Finding 2: `ideasPerBody===2` không sống cùng "đúng 2 cụm guide" + rubric "2 ý/body" + user line

- **Severity:** Critical
- **Location:** Phase-01 `ideasPerBody`; phase-02 override chỉ §6; `TASK_2_GENERATION_RULES`; user line
- **Flaw:** 4 lớp cùng payload:
  1. Rubric inject mọi T2: "Each body … develop **exactly 2 distinct main ideas**" (`ielts-writing-framework.ts:8`) qua `buildSampleEssayMessages` `:40`. Lock 9 **cấm** sửa `TASK_2_GENERATION_RULES`.
  2. Phase-01: `ideasPerBody===1` chỉ one-sided; **còn lại = 2** (4 ý/bài).
  3. Phase-02: override "exactly 2 distinct main ideas" **chỉ** khi `ideasPerBody===1` — thêm 1 dòng, **không** xóa rubric. Non-§6 vẫn thấy "2 ý/body".
  4. CONTENT: "use EXACTLY its two idea clusters. Do not invent a third idea". User line giữ "two developed body ideas" (`sample-essay-prompt-builder.ts:59`) — phase-02 không đụng. Repair `word_over_max` = "keeping two body ideas" (`ielts-writing-framework.ts:85`).
  Guide body `ideas[]` 1–2 phần tử (`writing-guide-prompt-builder.ts:94`). 2 cluster × 1 idea + `ideasPerBody=2` = phải bịa ý 3–4.
- **Failure scenario:** Cause-solution / discuss-both / AD. System: rubric 2ý/body + TEMPLATE ideasPerBody 2 + CONTENT 2 cluster cấm bịa + 6 colloc + ≥3 cohesion + 250–300. Model nhồi 4 ý → `word_over_max` → repair cắt cohesion/stem-forbid trước. Hoặc nén 2 cluster → `ideasPerBody` chết. Phase-03 lock "ideasPerBody 1" chỉ one-sided; không test non-§6 **không** đòi 4 ý khi guide có 2 cluster. Assumption "override wording §6 đủ" sai cho 9/10 type.
- **Evidence:** `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:5-8,33-34,85`; `apps/api/src/writing-questions/sample-essay-prompt-builder.ts:40,59`; `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:40` (lock 9); `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-01-start.md:36,85`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-02-wire-sample-prompt-and-bump-version.md:38,68`; `plans/260818-1230-task-2-sample-templates-and-cohesion/research/researcher-02-task2-sample-templates-cohesion.md:59-76`
- **Suggested fix:** Mọi type khi guide present: 1 cluster = 1 body idea (ideasPerBody hiệu dụng = len(guide.ideas) per body). Xóa default `2`. One-sided override + **che** rubric: 1 dòng "Ignore the two-ideas-per-body rubric sentence; develop one idea per body in 4–7 sentences". Đổi user line `:59` cùng lúc. Test non-§6 + guide 1+1 idea: system **không** còn "exactly 2 distinct main ideas" trần.

---

## Finding 3: Bump version sau 1218 = T1 herd 1 vision + 3 Flash; cấm prewarm; GET fallback trả essay ungrounded

- **Severity:** Critical
- **Location:** Lock 6/8; phase-02 bump; 1218 lock 6/8 + P2 freshness; GET catch T1
- **Flaw:** Bump `IELTS_WRITING_FRAMEWORK_VERSION` → **mọi** `sampleEssayFrameworks[old]` miss, T1 lẫn T2 (`sample-essay.service.ts:35-41`). 1218 P2: T1 miss inventory = miss guide/colloc; `generateOnDemand` gọi inventory (luna vision) rồi Flash 3 surface. 1218 P3 force **3** câu, không fleet. 1230 cấm prewarm / `$unset`. Risk phase-02 "Bump regen T1 / Expected" đếm 1 essay completion. Sai. T1 GET gen fail vẫn `firstCleanTask1Fallback` (`sample-essay.service.ts:43-46,64-75`) — essay `2026-08-16-v1` ungrounded (warehouse/kiln) serve nếu overview sạch số. 1230 **cấm** sửa GET path. 1218 redteam đã ghi fallback này; 1230 tăng traffic vào catch.
- **Failure scenario:** Cook 1218 P2 rồi 1230 P2. Deploy. 50–N published T1 chưa inventory. User mở sample → miss version → guide miss inventory → 1 vision + guide Flash + colloc Flash + essay Flash. Song song N user = quota 503. Gen T1 throw (ảnh/inventory) → GET trả sample cũ độc. Goal 1218 "0 warehouse" chết đúng lúc 1230 "accept T1 regen". T2 chỉ 1 Flash (guide stamp còn) — cost model plan chỉ đúng T2.
- **Evidence:** `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:3`; `apps/api/src/writing-questions/sample-essay.service.ts:35-75`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:197-216`; `plans/260818-1218-task-1-image-grounded-learning-content/plan.md:34,36` (lock 6, 8); `plans/260818-1218-task-1-image-grounded-learning-content/phase-02-wire-inventory-into-task-1-surfaces.md:20-25,38-42`; `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:37-39`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-02-wire-sample-prompt-and-bump-version.md:69-70,91-92`; `plans/260818-1218-task-1-image-grounded-learning-content/reports/redteam-security-adversary.md:49`
- **Suggested fix:** Bump **sau** 1218 P3 **và** prewarm `--task task1` (inventory+essay) trước public — phá lock 8 1230 một phần, hoặc chấp nhận. Tách version T1/T2 nếu product cần T2 regen không đụng T1. GET T1: sau 1218, đừng fallback entry pre-inventory. Đếm cost = 4 call × #T1 published, ghi phase-02, không "Expected".

---

## Finding 4: Selector keyword global — `issue`/`solution`/`outweigh` cướp opinion/extent trước khi tới họ AD

- **Severity:** High
- **Location:** Phase-01 bước 2–3; lock 5; risk table chỉ CAUSE
- **Flaw:** Thứ tự:
  1. BOTH / `discussion`
  2. type AD **hoặc OUTWEIGH** (mọi type còn lại)
  3. type `problem-solution` **hoặc (PROBLEM ∧ SOLUTION ∧ ¬CAUSE)** — **không** gate type
  6. mới tới EXTENT → balanced
  Risk phase-01 chỉ thu hẹp CAUSE khi two-part. `issue`/`problem`/`measure`/`solution`/`outweigh` không thu hẹp. Researcher-02 cùng thứ tự. Đề opinion thật: "unemployment is the most serious **problem** … best **solution** is education. **To what extent** do you agree?" → bước 3 = `problem-solution`, EXTENT không bao giờ chạy. "Do the advantages **outweigh** … **to what extent** do you agree?" → bước 2 = AD, không balanced. Lock 5: outweigh ≠ §7 — cố ý; extent+problem thì **không** cố ý.
- **Failure scenario:** Admin tag `agree or disagree`. Prompt có "problem" + "solution" (rất thường). Sample ROLE = problems/solutions. Guide 2 ý cùng phía (Finding 1) → fallback hoặc bịa policy. Test mistag chỉ `discuss both` trên `opinion` + `to what extent` trên `agree or disagree` **sạch** (không problem/outweigh). Table-driven 10 type happy-path không bắt.
- **Evidence:** `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-01-start.md:46-59,72,91`; `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:36` (lock 5); `packages/contracts/src/grading-contracts.ts:26-37`; `plans/260818-1230-task-2-sample-templates-and-cohesion/research/researcher-02-task2-sample-templates-cohesion.md:100-112`
- **Suggested fix:** Bước 3 keyword PROBLEM∧SOLUTION **chỉ** khi `type` ∈ {`problem-solution`,`causes, problems and solutions`,`two-part question`,`report`}. OUTWEIGH chỉ thắng khi type ∈ AD family **hoặc** prompt là câu outweigh chuẩn (`advantages … outweigh … disadvantages`), không cướp `agree or disagree` có chữ outweigh. Test: opinion + problem/solution + to what extent → **balanced**, không problem-solution.

---

## Finding 5: Lock 5 "EXTENT **và** Body 1 đã là view kia" không implement được ở selector

- **Severity:** High
- **Location:** plan.md lock 5 vs phase-01 bước 6 vs phase-03 matrix
- **Flaw:** Selector `(type, prompt)` — không đọc guide (`phase-01-start.md:32`). Lock 5 balanced = `to what extent` **và** Body 1 đã other-view. Phase-01 bước 6: EXTENT → `agree-disagree-balanced` **không điều kiện**. Phase-03 test: `to what extent` → balanced + concession. Guide hiện không type-aware (Finding 1) → Body 1 **gần như không bao giờ** other-view. Nhánh balanced hoặc (a) trái lock 5, hoặc (b) lock 4 fallback → concession bắt buộc trên bài one-sided thật.
- **Failure scenario:** "To what extent do you agree that universities should…" Guide Body 1 = lý do ủng hộ. Selector balanced + `COHESION: … concession, contrast`. Model nhét "While some argue…" không có trong guide → bịa counter (lock 4). Hoặc bỏ concession → phase-03 token test vẫn xanh vì chỉ soi system.
- **Evidence:** `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:36`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-01-start.md:59`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-03-lock-tests-and-smoke-runbook.md:35-36`; `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:80`
- **Suggested fix:** Chọn 1: (A) bỏ "và Body 1 đã view kia" khỏi lock 5 — balanced = EXTENT only, **và** sửa guide Body 1 = concession trước bump; (B) selector không bao giờ balanced cho đến khi guide có role; EXTENT + guide same-side → one-sided. Phase-01/03 phải khớp lock.

---

## Finding 6: `requiredCohesionFns` không đạt minimum 3 cho one-sided / report / AD trần

- **Severity:** High
- **Location:** Phase-01 cohesion rule; lock 7; phase-03 one-sided
- **Flaw:** "mọi plan gồm `reference`. Thêm concession+contrast cho discuss-both/balanced. Thêm `result` cho cause-*/problem-solution. Thêm `additive`. Minimum 3." One-sided / report-generic / two-part-generic / AD không outweigh = `reference` + `additive` = **2**. Thiếu fn thứ 3. Phase-03 one-sided: "không concession bắt buộc" — không nói fn nào thế chỗ. Lock 7: prompt ≥3 function. Cook sẽ bịa contrast (cấm trên §6 one-sided — researcher-02 cấm `On the other hand` khi không 2 phía) hoặc result giả.
- **Failure scenario:** `agree or disagree` không extent. Plan `requiredCohesionFns=['reference','additive']`. Phase-02 "Realize at least 3 functions from … This essay must include: …" — list 2. Test "≥3" fail hoặc cook nhét contrast → sample one-sided có concession/contrast máy móc (đúng Band 6 plan muốn tránh).
- **Evidence:** `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-01-start.md:37,61`; `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:38` (lock 7); `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-02-wire-sample-prompt-and-bump-version.md:49`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-03-lock-tests-and-smoke-runbook.md:35`; `plans/260818-1230-task-2-sample-templates-and-cohesion/research/researcher-02-task2-sample-templates-cohesion.md:219` (mọi bài phải reference; §6 không bắt contrast)
- **Suggested fix:** One-sided/report/generic: `reference` + `additive` + `result` (cầu idea→effect, framework đã đòi no causal jump). Cấm `concession`/`contrast` trên one-sided. Test lock đúng 3 id.

---

## Finding 7: Lock 8 "cook sau 1204 P1" ≠ `blockedBy` cả 1204; force c2 sau bump = trả tiền essay T1 lần 2

- **Severity:** Medium
- **Location:** plan.md blockedBy + lock 8; 1204 P3 force c2
- **Flaw:** `blockedBy: 260818-1204` (cả plan). Lock 8: sau **1204 P1** + 1218 P2. 1204 không bump `GUIDE_SCHEMA_VERSION` (`writing-question-contracts.ts:62` giữ `2026-08-16-v1`). P3 force c2 đổi `writingGuide` → `writingGuideDigest` đổi → `createSampleSourceHash` miss (`sample-source-identity.ts:39`) → GET sample T1 trả 1 essay (và sau 1218: inventory path). Nếu 1230 bump **trước** 1204 P3: mọi T1 (kể c2) regen neo guide **EN** còn stamp current (1204 lock: cache EN vẫn serve). P3 force c2 → hash miss → essay **lần 2**. 1204 non-goal "essay trừ cascade 1 câu c2" — 1230 biến cascade thành fleet T1.
- **Failure scenario:** Merge 1230 sau 1204 P1, chưa P3. Public GET c2 sample bake essay trên guide EN. 1204 P3 force guide VI → sample miss lại. Double pay đúng URL prod `6a156b2648e1713b2ca370c2`. Lock 8 "sau P1" đủ cho prompt guide, không đủ cho hash cascade.
- **Evidence:** `plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md:9-11,39,48`; `plans/260818-1204-fix-writing-guide-english-leak/plan.md:11-12,48,62`; `apps/api/src/ielts-writing-framework/sample-source-identity.ts:32-41`; `packages/contracts/src/writing-question-contracts.ts:62`
- **Suggested fix:** `blockedBy` 1204 **P3 xong** (force c2 trước bump), hoặc bump xong **cấm** GET sample c2 đến khi force guide xong rồi mới admin force essay. Sửa lock 8: "1204 P3 + 1218 P3 rồi mới 1230 P2".

---

## Finding 8: Phase-02/03 citation + grep version = cook đụng nhầm `GUIDE_SCHEMA_VERSION`

- **Severity:** Medium
- **Location:** Phase-02 hash/version; phase-03 GET; grep `2026-08-16-v1`
- **Flaw:** (1) Phase-02: "Hash **không** chứa prompt text `:32-42`" — dòng đó **có** `prompt` (bảng researcher-01). Cook có thể tin đổi `question.prompt` không miss cache. (2) "tests pin version string nếu có (grep `2026-08-16-v1` trong `apps/api`)" — **0** test API pin literal; chỉ const `:3`. Grep rộng repo trúng `GUIDE_SCHEMA_VERSION = '2026-08-16-v1'` + contracts test `:52,:104`. Lock 6 cấm bump GUIDE. (3) Phase-03 "đừng thêm parse-on-read" trên file **đã** normalize-on-read `:86-88`.
- **Failure scenario:** Cook "fix pin" đổi `GUIDE_SCHEMA_VERSION` → mọi writing-guide miss + cascade hash essay (ngoài scope, double pay Finding 3/7). Hoặc xóa `normalizeSections` trên GET → 3-part cache T2 serve lại (đúng bug 260816-2032). Phase-02 bump `2026-08-18-v1` không có test export ≠ old — success criteria không khóa.
- **Evidence:** `apps/api/src/ielts-writing-framework/sample-source-identity.ts:32-41`; `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:3`; `packages/contracts/src/writing-question-contracts.ts:62`; `packages/contracts/test/admin-question-learning-content-contracts.test.ts:52,104`; `apps/api/src/writing-questions/sample-essay.service.ts:78-88`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-02-wire-sample-prompt-and-bump-version.md:19,60`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-03-lock-tests-and-smoke-runbook.md:19`
- **Suggested fix:** Sửa câu hash: "system prompt/ANCHORING không nằm trong hash; `question.prompt`/`type`/`writingGuide` có". Grep pin: chỉ `IELTS_WRITING_FRAMEWORK_VERSION` definition. Phase-03: "giữ normalize-on-read; không thêm word-count floor". Thêm 1 test `IELTS_WRITING_FRAMEWORK_VERSION !== '2026-08-16-v1'` và `GUIDE_SCHEMA_VERSION === '2026-08-16-v1'`.

---

## Finding 9: Guide dạy opener EN; sample cấm cùng họ stem — ANCHORING mới cắt intro hint

- **Severity:** Medium
- **Location:** Phase-02 ANCHORING rewrite; guide academic register; PDF §6
- **Flaw:** Guide: `Paraphrase/thesis hints may suggest formal academic openers as quoted examples (e.g. "It is widely acknowledged that...")` (`writing-guide-prompt-builder.ts:65`). PDF §6 opener = đúng list FORBIDDEN phase-02 (`It is a common belief that`, `I completely agree with this view for several reasons`). ANCHORING cũ: follow `paraphraseHint/thesisHint` (`sample-essay-prompt-builder.ts:74`). ANCHORING mới (phase-02) **xóa** câu intro/conclusion hints — chỉ 2 idea clusters + ROLE. Sample cấm stem; guide vẫn nhúng stem họ hàng trong JSON user. Model nhận 2 tín hiệu.
- **Failure scenario:** Guide thesisHint quote "It is widely acknowledged…". FORBIDDEN không có đúng chuỗi đó. Sample copy opener guide → máy móc Band 6, smoke "0 stem cấm" vẫn pass. Hoặc model bỏ intro guide → thesis lệch (phase-03 bảo giữ neo ý, không nói intro).
- **Evidence:** `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:65`; `apps/api/src/writing-questions/sample-essay-prompt-builder.ts:72-75`; `raw-data/Template_WT2_.md:142-143`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-02-wire-sample-prompt-and-bump-version.md:47-50,67`; `plans/260818-1230-task-2-sample-templates-and-cohesion/phase-03-lock-tests-and-smoke-runbook.md:18,43`
- **Suggested fix:** ANCHORING mới vẫn: intro/conclusion follow guide hints **trừ** khi hint chứa FORBIDDEN stem. Mở rộng FORBIDDEN họ `It is widely acknowledged` / `It is true that`. Hoặc (đúng C) cấm guide quote opener EN. Test: guide chứa "It is a common belief" → system vẫn FORBIDDEN + ROLE không bắt copy hint đó.

---

## Verified không đảo (đừng audit-flip)

- Bump version **cần** để cache 4-part nhận prompt mới — generation prompt không trong hash. `verified by sample-source-identity.ts:32-41` + `sample-essay.service.ts:78-80`.
- 1218 lock 6 cấm bump trong **plan 1218** — 1230 được quyền bump; conflict là **cost T1**, không phải "1230 được bump". `verified by 1218/plan.md:34,46`.
- `buildGenerationRules('task2')` bỏ `type` — `verified by ielts-writing-framework.ts:33-34` + test `:22-29`. Selector riêng sample = đúng chỗ (nếu chấp nhận Finding 1).
- Test neo `Develop EXACTLY its two body ideas` phải đổi — `verified by sample-essay-prompt-builder.test.ts:52`.

---

```
Status: DONE_WITH_CONCERNS
Summary: Plan A-only + fallback + rubric 2ý/body + bump sau 1218 không tạo sample type-aware rẻ. 3 critical: role chết vì guide generic; ideasPerBody=2 vs 2 cluster; T1 herd 4 AI call + fallback ungrounded.
Concerns/Blockers: Không cook phase-02 đến khi (1) quyết guide role-aware cùng PR hoặc hạ success "template theo đề", (2) ideasPerBody=1 khi guide 1 idea, che rubric, (3) bump sau 1218 P3 + prewarm T1 hoặc tách version, (4) thu hẹp keyword bước 2–3. Lock 5 vs phase-01 EXTENT mâu thuẫn — chọn 1 trước test.
```
