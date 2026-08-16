# Task 1 overview generation surfaces

Date: 2026-08-16  
Role: researcher/scout  
Scope: inventory mọi surface sinh/validate overview Task 1; 4 rule mới (no figures / type-selected features / 2-3 câu / 3 teaching surfaces đồng bộ).  
Không sửa product code.

## Verdict (ranked)

1. **Hybrid, prompt-first** — thêm rule no-figures + type-selected features vào rubric/guide/sample/rewrite; body vẫn bắt buộc concrete figures. **Giữ overview đúng 2 câu** trừ khi owner đảo quyết định đã khóa. Validator số chỉ soft/sau, hẹp.
2. Prompt-only, không validator số — rẻ, đủ cho sample/guide; rewrite học viên đã nhét số sẽ bị “preserve data” kéo lại.
3. Hard validator cấm mọi digit/số từ — **không làm**. FP quá nhiều (năm, 15-24, two categories, 5 stages, three times).

**Owner lock phải hỏi trước khi làm rule #3 (2-3 câu):** 2026-08-16 “overview giữ 2 câu” (`plans/260815-2142-.../plan.md:67,108`) + 260723 decision 3 “Overall đúng 2 câu” (`plans/260723-1201-.../plan.md:34`). Không đảo thầm.

---

## Surface map

| Surface | Ngôn ngữ | Sinh overview? | Validate overview? | Cache |
|---|---|---|---|---|
| Canonical rubric `TASK_1_GENERATION_RULES` | EN | Inject vào sample + rewrite + **guide Task 1** + grading coaching Task 1 | Không | Version qua caller |
| Sample essay prompt | EN prose | Có | Qua `validateWritingStructure` | `IELTS_WRITING_FRAMEWORK_VERSION` + sourceHash |
| Improved-essay rewrite prompt | EN prose | Có (rewrite 4 đoạn) | Cùng validator khi `enforceFramework` | Snapshot per submission; **không** invalidate theo version |
| Writing guide `t1-overview` | VI hint (`overviewHint` ≤30 từ) | Hint, không viết essay | Zod + 4-section parity; **không** đếm câu / cấm số | `GUIDE_SCHEMA_VERSION` |
| Grading feedback | EN coaching | Không viết overview | Chấm TA (MISSING/WEAK/INCOMPLETE_OVERVIEW) | Không |
| FE scaffold + i18n + static fallback | VI/EN teaching | Không | Không | Static |
| Admin generate 3 surface | — | Plan `260815-0911` **todo**, chưa ship | — | — |

`structured-essay-form.tsx:27-34` chỉ vỏ 4 ô. Teaching nằm i18n + guide panel.

---

## A) English prose vs Vietnamese hints

**English overview prose (model viết đoạn Overview):**

- Sample: `sample-essay-prompt-builder.ts:24-29,40,57-58` — hard limit “overview exactly 2 sentences”; user “fully reports the visual/source facts”.
- Rewrite: `grading-rewrite-prompt-builder.ts:242-278,288-290` — roles intro/overview/body1/body2; HARD LIMITS “overview exactly 2 sentences”.
- Rubric shared: `ielts-writing-framework.ts:17-24` — “overview paragraph must contain exactly 2 sentences”. Inject: sample `:40`, rewrite `:278`, **guide Task 1** `writing-guide-task1-system-prompt.ts:17`, grading Task 1 coaching `ielts-writing-framework.ts:48-49` + `grading-prompt-builder.ts:343`.

**Vietnamese hints (dạy, không phải câu overview):**

- `writing-guide-task1-system-prompt.ts:24,33,38-42` — `overviewHint` VI; matrix 4 `visualType`.
- Render: `writing-guide-task1-section-views.tsx:34-40` badge loại + “Định hướng”.
- Static fallback: `writing-guide-panel.tsx:343-347` “Nêu 2-3 xu hướng/đặc điểm”.
- Placeholder form: `apps/web/src/i18n/locales/vi/submission.json:54-56` / `en/submission.json:54-56` “2-3 xu hướng / 2-3 key trends”.
- Contract comment: `writing-question-contracts.ts:150-157` — hint “1-2 features”.

**Không sinh overview:** collocation service; admin crawl; student textarea.

---

## B) Cấm số trong overview? Hiện không. Nhiều chỗ còn khuyến khích.

**Không có** instruction “overview không được chứa số/figures”.

**Khuyến khích số / facts (overview không loại trừ):**

| Chỗ | Text | path:line |
|---|---|---|
| Sample hard limit | “Never invent percentages, years, or quantities **absent**…” → số **có trong visual** được phép | `sample-essay-prompt-builder.ts:28` |
| Sample user | “fully reports the visual/source facts” | `:58` |
| Rubric body | “preserve every fact… never invent numbers not present” | `ielts-writing-framework.ts:23` |
| Rewrite | “preserve all data references, statistics”; “Do NOT add statistics… not present” | `grading-rewrite-prompt-builder.ts:260,271` |
| Rewrite HARD LIMITS | “body paragraphs with **concrete source detail**” — overview im lặng | `:290` |
| Guide process | “OVERVIEW teaches the **number of stages**” | `writing-guide-task1-system-prompt.ts:42` |
| Guide body | “twice as many”; “group relevant figures” | `:44` |
| Grading TA sweep | “overview present and **supported by data**” | `grading-prompt-builder.ts:181` |
| Official Band 6 (inject) | “supported using **figures/data**” | `:23,222`; taxonomy `:193` |
| Grading overview quality | “FOREGROUND **2-3 salient features** (highest and lowest…)” — không cấm số | `:174` |

**Fixture validator đã figure-free ở overview** (không phải rule):  
`ielts-writing-structure-validator.test.ts:34-35` — “housing remained the largest… entertainment… smallest”. Body **có** “thirty-eight percent” `:39-43`. Pattern đúng mục tiêu mới, nhưng **không enforce**.

**Body MUST have figures:** chỉ prompt (“concrete comparisons or stages” `ielts-writing-framework.ts:21`; “concrete source detail” rewrite `:290`; guide “never list every number” `:44`). **Không có** issue code “body thiếu số”.

---

## C) Hard-lock “exactly 2 sentences”

Runtime (đổi 2 → 2-3 phải sửa hết 4 lớp, cùng pattern intro-1-câu):

| Lớp | File:line | Hành vi |
|---|---|---|
| Rubric | `ielts-writing-framework.ts:20` | “exactly 2 sentences” |
| Repair | `ielts-writing-framework.ts:87-88` | `overall_sentence_count` → rewrite đúng 2 câu |
| Validator | `ielts-writing-structure-validator.ts:107-108` | `sentenceCount !== 2` → fail. **Mọi** role `overview` (Task 1 only) |
| Sample hard limit | `sample-essay-prompt-builder.ts:27` | “overview exactly 2 sentences” |
| Rewrite HARD LIMITS | `grading-rewrite-prompt-builder.ts:290` | cùng wording — **shared cả Task 2 prompt** (xem F) |
| Parse sample | `sample-essay-model-output.ts:59-60` | gọi validator |
| Parse rewrite | `grading-generated-rewrite-response.ts:89-107` | `enforceFramework` → cùng code |
| Repair expand | `grading-rewrite-prompt-builder.ts:71` | `overall_sentence_count` → expand words |

Tests lock wording **2**, không có test “3 câu overview fail”:

- `ielts-writing-framework.test.ts:25`
- `sample-essay-prompt-builder.test.ts:132`
- Fixture 2 câu pass: `ielts-writing-structure-validator.test.ts:34-35,48-50`
- Sample framework fixture 2 câu: `sample-essay-framework.service.test.ts:88`

Teaching **2-3 features ≠ 2-3 sentences**: panel `:344`, i18n vi/en `:56`, grading `:174`. Guide comment “1-2 features” (`writing-question-contracts.ts:152`). Đổi “2-3 câu” = đảo lock 2 câu, không chỉ sửa copy FE.

---

## D) Cache / version — concert/festival sample stale

**Hiện tại**

- `IELTS_WRITING_FRAMEWORK_VERSION = '2026-08-15-v1'` — `ielts-writing-framework.ts:3`
- `GUIDE_SCHEMA_VERSION = '2026-08-15-v2'` — `writing-question-contracts.ts:59`
- `COLLOCATION_PROMPT_VERSION = '2026-08-15-v1'` — `collocation.service.ts:20` — **không** bump nếu chỉ đổi overview prose

**Public GET có regen (không chỉ prewarm)**

- Sample: `GET .../sample-essay` → `getOrGenerateSampleEssay` (`writing-questions.controller.ts:86-89`; `sample-essay.service.ts:25-47`). Miss / sai version / `sourceHash` lệch → 1 AI run, persist dưới version key. Fail → legacy `sampleEssay` hoặc 503.
- `sourceHash` = task+type+prompt+imageUrl+**writingGuideDigest**+collocationDigest (`sample-source-identity.ts:32-42`). Guide đổi → essay stale dù cùng framework version.
- Guide: `GET .../writing-guide` lazy khi `writingGuide.version !== GUIDE_SCHEMA_VERSION` (`writing-guide.service.ts:102-118`).
- Prewarm optional: `deployment-guide.md:163-176`. README `:107-119`.

**Improved essay không theo version**

- `resolveGradingRewriteCache` (`grading-rewrite-cache.ts:23-85`) **không** đọc `rewriteFrameworkVersion`. Hit nếu 4 đoạn + 10 collocation + bands/wordCount.
- Version chỉ ghi telemetry (`grading-rewrite.service.ts:153`). Essay cải thiện cũ (kể cả concert/festival rewrite) **giữ nguyên** đến khi user generate lại / cache collocation hỏng.

**Phải bump gì**

| Đổi | Bump | Ai regen |
|---|---|---|
| Rubric / sample prompt / validator câu / no-figures sample | `IELTS_WRITING_FRAMEWORK_VERSION` → vd `2026-08-16-v1` | Sample: GET đầu hoặc prewarm. Rollback = binary cũ đọc key cũ |
| Guide matrix / overviewHint teaching / “đừng ghi số” trong hint | `GUIDE_SCHEMA_VERSION` → vd `2026-08-16-v1` | Guide lazy GET. Digest đổi → sample cũng stale |
| Chỉ FE fallback/i18n | Không | Tức thì |
| Chỉ rewrite prompt, không đổi sample | Không bắt buộc framework bump; **rewrite cũ không tự chạy lại** | |

Concert/festival screenshot = sample cache dưới `2026-08-15-v1`. Bump framework (và guide nếu đổi hint) + deploy → **GET public tự regen**. Prewarm tránh latency 15–60s / 503. Không bump = user mãi thấy bài cũ.

`260723-1201` từng khóa “public GET cache-only” (`plan.md:42,74`). **Superseded** bởi lazy GET (`plans/260814-sample-essay-guide-anchored-lazy-generation/plan.md:3-8`; code hiện tại).

---

## E) Validator “no figures in overview”

**Không làm hard ban digit.** FP chắc:

| Token | Vì sao xuất hiện hợp lệ |
|---|---|
| `1990`, `2005-2010` | Trục thời gian / “over the period 1990–2010” |
| `15-24`, `65+` | Tên nhóm tuổi = category, không phải value |
| `two categories`, `three times`, `the second highest` | Đếm/so sánh định tính |
| `five stages`, `3 stages` | Guide process **bắt** dạy số bước (`writing-guide-task1-system-prompt.ts:42`) |
| Compass `north-east` | Không digit; regex chữ số không dính — nhưng “2 buildings in the north” thì dính |
| `21st`, `3.5%` | `countEnglishSentences` đã bảo vệ decimal (`ielts-writing-structure-validator.ts:44`) — detector số khác sẽ bắt `%` |

**Body must-have-figures** cũng khó: map/process không có %; “relocated to the east” hợp lệ không số.

**Ranked**

1. **Prompt-only + 1 test fixture** (overview figure-free, body có số) — khớp fixture sẵn `:34-43`. Rẻ, ít FP.
2. **Hybrid (khuyến nghị nếu muốn gate):** prompt + validator **hẹp** trên role `overview` only: `%`, `percent`, currency, decimal quantities (`38`, `1.2 million`). Allowlist năm `19xx/20xx`, age-band `\d{1,2}-\d{2}`, word-numbers `two/three`. Process: **cấm số giai đoạn trong overview** hoặc đổi guide “start→end, linear/cyclical” **không** “number of stages”. 1 repair attempt, issue code mới (không nhét vào `overall_sentence_count`).
3. Regex mọi `\d` — reject.

Grading “supported by data” (`grading-prompt-builder.ts:181`) + Band 6 figures/data = **mâu thuẫn** với no-figures-in-overview nếu không sửa sweep: data support = **body**, overview = qualitative selection.

Rewrite “preserve all data references” (`:260`) sẽ **giữ số học viên đã viết trong overview**. Cần exception: overview strip/generalize figures; body giữ số.

---

## F) Task 2 phải byte-identical?

**Rewrite prompt: có, machine-gated.**  
`grading-rewrite-prompt-builder.test.ts:355-385` (marker) + `:388-445` (4 variant full-string vs `grading-rewrite-prompt-builder.task2-prompt-snapshot.json`).

**Landmine:** HARD STRUCTURE LIMITS **không** nhánh `isTask1`. Mọi Task 2 system (base / collocation-repair / framework-repair / alignment) chứa `overview exactly 2 sentences` (verified snapshot). Đổi dòng Task 1 trong block đó → **gãy 4 test byte-identity**.

An toàn:

- Đổi `TASK_1_GENERATION_RULES` — Task 2 snapshot **không** chứa “overview paragraph must contain exactly 2” (verified).
- Đổi `describeWritingStructureRepairs` `overall_sentence_count` — chỉ hiện khi repair issue đó; snapshot framework-repair dùng `word_over_max,body_sentence_count`.
- Đổi guide Task 1 / sample Task 1 hardLimits / validator overview — Task 2 không có role overview (`EXPECTED_ROLES.task2` `ielts-writing-structure-validator.ts:33-34`).
- **Không** sửa dòng HARD LIMITS Task 1 trừ khi tách `${isTask1 ? task1Limits : ''}` rồi **cập nhật snapshot** (phá contract 260814-1338 trừ khi tách trước).

Identity tests khác (không phải rewrite snapshot):

- `ielts-writing-framework.test.ts:20-26` — Task 2 intro đúng 2 câu
- `ielts-writing-structure-validator.test.ts:83-96` — Task 2 intro 2 vs 1
- `sample-essay-prompt-builder.test.ts:134-136` — Task 2 “introduction: exactly 2 sentences”
- `grading-prompt-builder.test.ts:146-152` — Task 2 system không leak Task 1 guidance literals
- `writing-guide-prompt-builder.test.ts:144-161` — Task 2 guide không collocation, academic register

Guide bump `GUIDE_SCHEMA_VERSION` regen **cả Task 2 guides** (cùng key). Shape Task 2 không đổi → cost, không đổi contract. `260815-2142` đã chấp nhận (`plan.md:57,96`).

---

## G) Overlap plans

### `260723-1201` — in-progress, phase 4 eval còn mở

- Decision 3 **khóa** “Overall đúng 2 câu” (`plan.md:34`); phase 1 shipped validator/rubric (`phase-01:24`).
- Decision 11 cache-only GET — **stale vs code** (lazy GET 260814).
- Phase 4 eval không có gate “overview không số” (`writing-framework-metrics.ts` — fabricatedStatistics, structureValid, không figure-in-overview).
- Đổi 2 → 2-3 = **đảo decision đã verify**. Phase 4 baseline/frameworkVersion phải re-stamp nếu đổi rubric.

### `260815-2142` — completed

- Đã ship: 4 kind, `visualType`, matrix overview/body, intro đúng 1 câu, overview **giữ 2 câu** (owner 2026-08-16).
- Matrix đã gần rule #2: no-change = biggest/smallest; changes-over-time = main trends; map = appeared/disappeared/converted; process = stages + start→end (`writing-guide-task1-system-prompt.ts:38-42`).
- **Thiếu vs request mới:** similarities/differences tường minh; no-figures; 2-3 **câu**; sample/rewrite không nhắc matrix (chỉ “follow visualType + overviewHint” `sample-essay-prompt-builder.ts:79`).
- Đổi overviewHint teaching → bump `GUIDE_SCHEMA_VERSION` (hiện `2026-08-15-v2`).

### `260814-1338` — completed

- Task 2 rewrite byte-identical + snapshot. Mọi sửa `grading-rewrite-prompt-builder.ts` phải giữ 4 variant.
- Academic-report vocab **thân bài/collocation**, không đụng overview figures.
- Pattern đúng: nhánh `isTask1` / extract Task 2 constant — **làm vậy cho HARD LIMITS** trước khi đổi overview.

---

## Phải đổi gì (nếu ship 4 rule)

Giữ 2 câu (khuyến nghị trừ owner đảo):

1. `TASK_1_GENERATION_RULES` — overview = selected max/min/trend/similarities/differences theo loại; **no specific figures**; body **must** cite source figures. Process: bỏ “number of stages” hoặc cho phép count-of-stages như exception.
2. Sample hard limits + anchoring — đồng bộ rubric; “facts in bodies, not overview”.
3. Rewrite Task 1 branch only — override “preserve all data” cho **overview**; HARD LIMITS tách khỏi Task 2 string.
4. Guide matrix + `overviewHint` instruction — “không nêu số liệu cụ thể”; similarities/differences; process không bắt “5 stages”.
5. Grading `TASK_1_FEEDBACK_GUIDANCE` — overview qualitative; “supported by data” = body. Tránh WEAK_OVERVIEW chỉ vì thiếu số trong overview.
6. FE: static fallback + i18n — “2 câu, không số, chọn đặc điểm theo loại”; phân biệt 2-3 **đặc điểm** ≠ 2-3 **câu**.
7. Bump `GUIDE_SCHEMA_VERSION` + `IELTS_WRITING_FRAMEWORK_VERSION`. Prewarm sau deploy. Rewrite cũ không tự sạch.
8. Tests: cập nhật lock “exactly 2” **chỉ nếu** owner đảo; thêm fixture no-figures overview / figures in body; Task 2 snapshot không đổi bytes.

Nếu owner chọn 2-3 câu: validator `2 <= n <= 3`; expected `'2-3'`; 4 lớp + snapshot tách HARD LIMITS; ghi rõ đảo `260723` + `260815`.

---

## Trade-off

| Option | Hiệu lực no-figures | Complexity | Maintenance | Cost regen | Fit |
|---|---|---|---|---|---|
| Prompt-only 4 lớp + FE | Trung (sample/guide tốt; rewrite học viên yếu) | Thấp | Thấp | Guide+sample lazy | KISS, khớp 260815 |
| Hybrid + validator hẹp | Cao hơn | Trung | Trung (allowlist) | + repair fail rate | Nên phase 2 |
| Hard digit ban | Ảo (nhiều false fail) | Thấp code / cao ops | Cao | Burst 503 | Không fit |
| Đổi 2→2-3 câu | Không liên quan figures | Trung (4 lớp + snapshot) | Trung | Như trên | **Đảo owner lock** |

Adoption: rubric/validator/guide ổn định (v0.0.43). Rủi ro chính = lock 2 câu + Task 2 snapshot + process “number of stages” + grading “supported by data”.

---

## Limitations

- Không mở screenshot concert/festival; suy stale cache từ version key + lazy GET.
- Không chạy live model / prewarm inventory.
- Không đếm bao nhiêu sample đang chứa số trong overview.
- Eval phase 4 `260723` chưa stamp lại — ngoài scope.
- Admin generate (`260815-0911`) chưa tồn tại — không inventory như surface sống.

---

## Unresolved

1. Owner giữ “overview đúng 2 câu” hay đảo sang 2-3 **câu**? (2-3 **đặc điểm** đã có ở FE/grading.)
2. Process overview: cấm “5 stages” hay exception?
3. Năm (`from 1990 to 2010`) trong overview: cấm hay cho là time label?
4. Rewrite đã cache: bỏ stale hay chỉ bài mới?
5. Grading có trừ TA khi overview có số không, hay chỉ dạy generation surfaces?

Status: DONE
Summary: Overview Task 1 khóa đúng 2 câu trên 4 lớp + snapshot Task 2 chứa dòng đó; không có cấm số — nhiều prompt còn khuyến khích. Sample/guide regen bằng bump version + public GET; improved essay không tự regen.
Concerns/Blockers: Đổi 2→2-3 câu đảo owner lock 2026-08-16 / 260723. Sửa HARD LIMITS shared gãy Task 2 byte-identity trừ khi tách `isTask1`.
