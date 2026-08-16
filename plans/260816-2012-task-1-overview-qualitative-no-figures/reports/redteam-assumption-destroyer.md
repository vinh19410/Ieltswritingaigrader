# Red team — Assumption Destroyer + Contract Verifier

Date: 2026-08-16
Plan: `plans/260816-2012-task-1-overview-qualitative-no-figures/`
Stance: hostile. Plan quality, not code lint.
Scope: plan.md + phase-01/02/03 vs live callers.

## Contract inventory (complete — not "update all callers")

### `validateWritingStructure`

| Caller | Path:line | Role |
|---|---|---|
| Definition | `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts:51` | Shared structure + (sau plan) content lint |
| Sample parse | `apps/api/src/writing-questions/sample-essay-model-output.ts:59` | `generationMode: true`; fail → bare `issues[].code` |
| Rewrite parse | `apps/api/src/grading/grading-generated-rewrite-response.ts:90` | `enforceFramework: true`; fail → `framework_structure` reason `"Rewrite response framework invalid: code,code"` |
| Eval surface | `apps/api/src/grading-evals/call-writing-framework-surface.ts:155-168` | Gọi rewrite parse; regex **cũ** lọc code trước khi repair |
| Unit tests | `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.test.ts:49+` | Fixture overview `:34-35` qualitative |

Khong caller khac (grep `*.{ts,tsx,js}`).

### `describeWritingStructureRepairs`

| Caller | Path:line |
|---|---|
| Definition | `ielts-writing-framework.ts:72` |
| Sample prompt | `sample-essay-prompt-builder.ts:36` — bare codes tu `parseGeneratedSampleEssay` |
| Rewrite prompt | `grading-rewrite-prompt-builder.ts:280` — **chi sau** `extractStructureIssueCodes` |
| Unit | `ielts-writing-framework.test.ts:30-31` — chi test `introduction_sentence_count` |

### `WritingStructureIssueCode`

| Surface | Path:line |
|---|---|
| Union | `ielts-writing-structure-validator.ts:10-18` — chua **khong** co `overview_specific_figures` |
| Field | `WritingStructureIssue.code` `:21` |
| Comment-only | `grading-rewrite-prompt-builder.ts:12` — "kept in sync" **nhung list rieng** |
| Switch | `describeWritingStructureRepairs` `:78-101` — default `"Fix structural issue: ${code}"` |
| Parallel list | `STRUCTURE_ISSUE_CODES` `:15-24` — **khong** typed `WritingStructureIssueCode` |
| Eval regex | `call-writing-framework-surface.ts:163-164` — list thu 3 |

### `IELTS_WRITING_FRAMEWORK_VERSION`

Hien `'2026-08-15-v1'` (`ielts-writing-framework.ts:3`).

| Caller | Path:line | Effect khi bump `2026-08-16-v1` |
|---|---|---|
| Sample GET cache key | `sample-essay.service.ts:34-36,50-53` | Miss → lazy regen |
| Sample generate/prewarm | `sample-essay-framework.service.ts:59,130`; `prewarm-sample-essay-framework.command.ts:20`; `prewarm-learning-content.command.ts:113`; `learning-content-prewarm.service.ts:130` | Default version moi |
| Rewrite persist label | `grading-rewrite.service.ts:153` | Chi metadata; **khong** invalidate cache |
| Rewrite usage log | `grading-rewrite-generation.ts:143` | Label |
| Eval metadata | `call-writing-framework-surface.ts:205`; `call-grading-model.ts:187,221` | Tag artifact version moi **khong** re-run eval |
| Tests | `sample-essay.service.test.ts:47`; `learning-content-prewarm.service.test.ts:84,103,173` | Import const — tu xanh |

Plan claim "bump = GET sample miss" **thieu** eval label + rewrite telemetry + prewarm default.

### `GUIDE_SCHEMA_VERSION`

Hien `'2026-08-15-v2'` (`packages/contracts/src/writing-question-contracts.ts:59`).

| Caller | Path:line |
|---|---|
| Guide GET/prewarm gate | `writing-guide.service.ts:102,117,135,182,194,328` |
| Prewarm inventory | `learning-content-prewarm.service.ts:158,202` |
| Contracts test | `packages/contracts/test/writing-question-contracts.test.ts:205-208` — chi format, **khong** pin string |
| Service tests | `writing-guide.service.test.ts`; `learning-content-prewarm.service.test.ts` |

Bump regen **ca Task 2** (cung field `writingGuide.version`). Sample `sourceHash` gom `writingGuideDigest` (`sample-source-identity.ts:39`) → guide moi lam sample entry version moi **cung** stale neu hash lech.

### `extractStructureIssueCodes`

| Surface | Path:line |
|---|---|
| Definition | `grading-rewrite-prompt-builder.ts:36-44` |
| Unique caller | `classifyRepairIssues` `:65` → `buildFullEssayRewritePrompt` `:253` |
| Tests | **0 file goi ham.** Repair tests (`grading-rewrite-prompt-builder.test.ts:43-120`) chi cover `word_over_max` / `body_sentence_count` / `word_under_min` / `role_mismatch` / `introduction_sentence_count`. Khong co `overall_sentence_count` hay code moi. |

---

## Finding 1: Lint hep khong implement duoc decision da khoa

- **Severity:** Critical
- **Location:** Phase 1, section "Architecture" lint; `plan.md` Validated decisions + Success Criteria; Phase 1 tests buoc 6
- **Flaw:** 4 pattern liet ke **khong bat** `5 stages`, `peaked at 80`, `20 per cent`, `thirty-eight percent`. Decision khoa: "digit (`5 stages`) cam"; "Cam numeral cu the"; "Cam hard `\d`". Test bat `5 stages` fail. Ba yeu cau nay mau thuan nhau — cook khong the viet helper dung spec ma van xanh test / dung owner rule.
- **Failure scenario:** Process overview "The process consists of 5 stages" (dung matrix hien tai `:43`) pass lint. Chart overview cau 3 "Sales peaked at 80" pass. British "54 per cent" pass. Model dung word-number "thirty-eight percent" nhu fixture body `:39` trong overview — van la so lieu cu the, van pass. Screenshot concert `%` thi bat duoc; process/map/bare quantity thi khong. Neu cook them `\d` de cuu test `5 stages` → FP nam/age-band ma plan cam. Neu giu 4 pattern → test `5 stages` do.
- **Evidence:**
  - Lint spec: `phase-01-start.md:65-71` (`%` / `percent`+digit / million / currency+digit / hedge+digit). "Khong bat: word-numbers."
  - Test bat fail: `phase-01-start.md:93` "`5 stages` fail"
  - Decision: `plan.md:38` "digit (`5 stages`) cam"; `plan.md:37` "cam hard `\d`"
  - Guide van day so buoc: `writing-guide-task1-system-prompt.ts:43` "OVERVIEW teaches the number of stages"
  - Researcher da liet `5 stages` / `3 stages` la FP neu ban digit: `plans/reports/researcher-2026-08-16-task1-overview-generation-surfaces.md:150`
  - Fixture body dung word-percent hop le: `ielts-writing-structure-validator.test.ts:39-43`
  - Research conventions: cau 3 la duong leak so (`researcher-2026-08-16-task1-overview-ielts-conventions.md:58-60` option D)
- **Suggested fix:** Chot 1 spec lint truoc khi code. Toi thieu: (1) pattern process `\b\d+\s*stages?\b` + `per\s*cent`; (2) bare quantity `\b\d[\d,.]*\b` sau allowlist nam/age-band — neu owner chap nhan FP; hoac (3) bo test `5 stages` fail va ghi ro process count **digit van pass** — dao decision `plan.md:38`, phai hoi owner. Khong duoc de 3 ve cung song.

## Finding 2: Phase 1 "khong sua rewrite/guide/grading" la sai hop dong

- **Severity:** Critical
- **Location:** Phase 1, section "Related Code Files" + "Non-functional"; `plan.md` "Ship 1+2 cung"
- **Flaw:** `TASK_1_GENERATION_RULES` + `validateWritingStructure` + `describeWritingStructureRepairs` la shared. Sua Phase 1 **da** doi rewrite prompt, guide Task 1 system, va grading coaching — du khong mo 3 file do. Phase 1 "Khong bump guide" + validator figure-lint → sample regen neo vao guide cu (overviewHint van quote so).
- **Failure scenario:** Cook merge Phase 1 truoc Phase 2 (phase file doc lap; Phase 3 song song 2). Rewrite system cung luc: `buildGenerationRules` = "2-3 + no figures" **va** HARD LIMITS `:290` "overview exactly 2" **va** `:260` "preserve all data". Model giu `54%` trong overview → validator moi fail → 1 repair → rewrite 500. Sample: `generateOnDemand` goi `getOrGenerateGuide` (`sample-essay-framework.service.ts:152-156`); GUIDE version chua bump → cache cu; ANCHORING `:79` "overviewHint decide what the overview summarizes" → copy so → lint fail.
- **Evidence:**
  - Phase 1 cam: `phase-01-start.md:30,82` "Khong bump guide"; "Khong sua: rewrite prompt, grading prompt, guide prompt"
  - `buildGenerationRules` inject: sample `:40`; rewrite `:278`; guide Task 1 `:17`; grading via `buildFeedbackCoachingGuidance` `ielts-writing-framework.ts:48-49` + `grading-prompt-builder.ts:343`
  - Validator rewrite: `grading-generated-rewrite-response.ts:89-106` + `grading-rewrite-generation.ts:109-113` `enforceFramework: true`
  - HARD LIMITS shared Task 2: `grading-rewrite-prompt-builder.ts:260,288-290`
  - Guide cache gate: `writing-guide.service.ts:102`
- **Suggested fix:** Gop Phase 1+2 thanh 1 cook window **va** liet ke caller shared o Related Files (3 ham tren). Phase 1 khong duoc merge/deploy mot minh. Neu van tach: Phase 1 chi rubric+test string, **chua** bat `overview_specific_figures` tren validator cho den khi rewrite exception + GUIDE bump land.

## Finding 3: Code moi co 3 registry; eval drop khi mix issue

- **Severity:** High
- **Location:** Phase 2, buoc 2 "Them `overview_specific_figures` vao `STRUCTURE_ISSUE_CODES`"; Related Files thieu eval
- **Flaw:** Them union member khong tu dong update `STRUCTURE_ISSUE_CODES` hay eval regex. `extractStructureIssueCodes` substring tren list thu 2. Eval regex la list thu 3. Khong test nao pin reason-string `Rewrite response framework invalid: overview_specific_figures`.
- **Failure scenario:** Production: `parseGeneratedRewriteResponse` tra 1 reason gom nhieu code (`grading-generated-rewrite-response.ts:105`). Neu quen `STRUCTURE_ISSUE_CODES` → `extract` tra `[]` → **khong** co repair framework (`grading-rewrite-prompt-builder.ts:279-281,326-329`) → retry mu → fail. Eval: reason `overview_specific_figures,overall_sentence_count` → regex `:163-164` chi bat code cu → `issues = ['overall_sentence_count']` **bo** figure-lint → repair chi sua cau → van con so → eval fail ngam.
- **Evidence:**
  - Union: `ielts-writing-structure-validator.ts:10-18`
  - List 2: `grading-rewrite-prompt-builder.ts:15-24,36-44`
  - List 3: `call-writing-framework-surface.ts:163-168` — neu match bat ky code cu, chi tra codes match
  - Production issues: `grading-rewrite-generation.ts:119` `[result.reason]`
  - Repair tests khong cover code moi: `grading-rewrite-prompt-builder.test.ts:43-120`
  - Phase 2 Related Files (`phase-02-guide-grading-rewrite-coaching.md:49-59`) **khong** co `call-writing-framework-surface.ts`, `grading-generated-rewrite-response.ts`
- **Suggested fix:** Derive `STRUCTURE_ISSUE_CODES` tu union (hoac `satisfies readonly WritingStructureIssueCode[]`). Them test: reason-string chua `overview_specific_figures` → system chua strip/generalize, **khong** `"Fix structural issue"`. Them code vao regex `:164` (caller thu 3). Khong viet "update all callers".

## Finding 4: GET sample khong dam overview moi — fallback = screenshot cu

- **Severity:** High
- **Location:** Phase 1 Success Criteria; `plan.md` Success "Sample concert/festival Overview: 2-3 cau, khong `%`"
- **Flaw:** Plan gia dinh bump version → user thay overview moi. Code: gen fail (1 repair het, leftover figures, guide neo so, thieu image) → serve `question.sampleEssay` legacy — dung bai co so ma screenshot dang to.
- **Failure scenario:** Deploy. GET concert. Cache miss. Guide/hint van quote `54%` hoac model copy visual vao overview. Repair 1 lan (`validated-writing-generation.ts:58,95-100`). Fail → `sample-essay.service.ts:42-44` tra legacy. Success criteria van "xanh" tren unit prompt match; production van `%`. Khong 503 neu legacy ton tai — monitoring "sample 503" trong Risk **khong** fire.
- **Evidence:**
  - Fallback: `sample-essay.service.ts:39-45`
  - 1 repair: `validated-writing-generation.ts:58,95`
  - Parse fail → issues codes: `sample-essay-model-output.ts:59-60`
  - Risk Phase 1 chi noi "sample 503 / repair leftover" (`phase-01-start.md:107`) — 503 **chi** khi **khong** co legacy
  - Docs cung fallback: `docs/deployment-guide.md` (changelog/sample lazy)
- **Suggested fix:** Success criteria phai do **response sections**, khong phai prompt. Fail-closed: khong serve legacy neu version key miss va gen fail (503 + metric). Hoac prewarm `--apply` **bat buoc** truoc traffic, fail list process questions. Note operator Phase 2 "optional" (`phase-02:73`) khong du.

## Finding 5: Band 6 verbatim + taxonomy van neo overview vao figures/data

- **Severity:** High
- **Location:** Phase 2 Requirements "Descriptor Band 6 giu verbatim"; `plan.md` success "Grader khong flag WEAK_OVERVIEW chi vi overview khong digit"
- **Flaw:** Doi 1 dong sweep (a) khong thang official TA block + error taxonomy. Model duoc lenh giu descriptor **nguyen van**. `INCOMPLETE_OVERVIEW` (khong phai WEAK_OVERVIEW) neo dung cau Band 6 "supported using figures/data". Success criteria sai **ma** loi.
- **Failure scenario:** Hoc vien overview qualitative, body du so. Sweep (a) moi pass. Model van emit `INCOMPLETE_OVERVIEW` / weakness TA vi Band 6 `:23` + taxonomy `:193`. Hoc vien van thay "Tong quan chua day du". Success "khong WEAK_OVERVIEW" van dat — bug doi ten.
- **Evidence:**
  - Band 6 official: `grading-prompt-builder.ts:23` "A relevant overview is attempted. Information is appropriately selected and supported using figures/data"
  - Test pin verbatim: `grading-prompt-builder.test.ts:220-223`
  - `INCOMPLETE_OVERVIEW` anchor: `task1-error-taxonomy.ts:187-194`
  - `WEAK_OVERVIEW` la Band 7 "clear overview" (`:175-184`) — khong phai "thieu digit"
  - Sweep (a) hien tai: `grading-prompt-builder.ts:181`; test `:207`
  - Phase 2 Related Files **khong** `task1-error-taxonomy.ts`
  - Research: Band 6 figures/data = **whole response**, khong overview sentence (`researcher-2026-08-16-task1-overview-ielts-conventions.md:19,39`)
- **Suggested fix:** Coach line phai noi **ro** Band 6 "figures/data" = body; `INCOMPLETE_OVERVIEW` khong dung khi body co so. Update taxonomy comment (khong can doi official quote). Doi success criteria sang: khong emit `INCOMPLETE_OVERVIEW`/`WEAK_OVERVIEW` **chi** vi overview thieu digit. Them test prompt: sweep (a) wording moi **va** coach body-data; giu verbatim Band 6 string.

## Finding 6: `overall_sentence_count` van trigger EXPAND — 4 cau overview bi keo dai

- **Severity:** High
- **Location:** Phase 2 Architecture "`shouldRequireExpansion`: KHONG them `overview_specific_figures`"; bo sot `overall_sentence_count`
- **Flaw:** Doi 2 → 2-3 lam `n=4` van ra `overall_sentence_count`. Regex expand `:71` van gom code nay. Repair user: "Expand to at least 160 words" (`:327-328`) — nguoc voi can **cat** ve 2-3 cau. Phase 1 repair copy "2-3 sentences" + expand = 2 lenh doi dau trong 1 attempt.
- **Failure scenario:** Model viet 4 cau overview (cau 3-4 nhet so — dung leak path research). Validator: sentence-count + figure-lint. Repair: strip so **va** them word. Model them cau → van `n>3` → het budget → sample fallback / rewrite fail.
- **Evidence:**
  - Expand regex: `grading-rewrite-prompt-builder.ts:69-71`
  - Expand copy: `:326-328`
  - Validator hien `!== 2`: `ielts-writing-structure-validator.ts:107-108`; plan doi `> 3` van dung cung code
  - Phase 2 chi noi khong them code **moi** vao expand (`phase-02:44,64`)
- **Suggested fix:** Bo `overall_sentence_count` khoi `shouldRequireExpansionForFrameworkIssues`. Repair sentence-count = rewrite overview ve 2-3, khong expand. Test: reason chua `overall_sentence_count` → **khong** "Expand to at least 160".

## Finding 7: Rewrite Task 1 hard-fail moi, test parse khong bat `enforceFramework`

- **Severity:** High
- **Location:** Phase 2 Functional rewrite; Out of scope "Force regen improved-essay"; landmine preserve-data
- **Flaw:** Sau ship, moi rewrite Task 1 phai qua figure-lint. Hoc vien de `around 54%` (bug goc). Prompt van co "preserve all data" cho den khi tach `isTask1`. 1 repair. Lich su 35% fail `word_over_max` (comment `:186`). Them hard fail. Test Task 1 parse **khong** bat `enforceFramework` — CI khong chung minh rewrite hoc vien co so van pass sau generalize.
- **Failure scenario:** User bam improved essay. Model giu so (preserve-data hoac copy student). Lint fail. Repair conflict. User 500. Cache cu van stale (chap nhan) — **rewrite moi** vo.
- **Evidence:**
  - Production enforce: `grading-rewrite-generation.ts:109-113`
  - Test Task 1 roles **khong** `enforceFramework`: `grading-generated-rewrite-response.test.ts:24-35` (overview = body1 Task 2, 1 cau — neu bat enforce se fail `overall_sentence_count` **ngay bay gio**)
  - Preserve shared: `grading-rewrite-prompt-builder.ts:260`
  - Cache khong doc version: `grading-rewrite-cache.ts:23-85` — plan dung, nhung chi bao ve **cu**, khong bao ve gen **moi**
- **Suggested fix:** Test parse Task 1 `enforceFramework: true` voi overview 2-3 cau qualitative + body co so → ok; overview `around 54%` → `framework_structure` + reason chua `overview_specific_figures`. Test prompt Task 1: exception generalize overview, **khong** "preserve all data" ap dung overview. Doi landmine thanh acceptance: Task 1 rewrite fixture (khong chi snapshot Task 2).

## Finding 8: Phase 3 success tu mau thuan; verify sai route

- **Severity:** Medium
- **Location:** Phase 3 Success Criteria + Implementation buoc 5
- **Flaw:** Success "Body placeholder van yeu cau so lieu". Body i18n **hien khong** yeu cau so lieu. Phase 3 "khong dam body". Sau cook, body van khong yeu cau so — checkbox khong the dat. Verify "mo `/submit` Task 1" — route that la `/submit/$questionId`.
- **Failure scenario:** Reviewer tick success theo "khong dam body". QA mo `/submit` 404. Copy "2-3 cau" vs "2-3 dac diem" — Risk Phase 3 tu nhan; copy de xuat `:34-36` van de "2-3 cau tom tat dac diem" khong cau "cau 3 chi khi con 1 dac diem" ma Response trong Risk yeu cau.
- **Evidence:**
  - VI body: `apps/web/src/i18n/locales/vi/submission.json:58-64` "Mo ta chi tiet nhom du lieu..." — khong "so lieu"
  - EN body: `en/submission.json:58-64` "Describe the first group of data in detail..."
  - Fallback body **co** so lieu: `writing-guide-panel.tsx:350-351` "voi so lieu cu the" — placeholder form thi khong
  - Route: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:17`; `routeTree.gen.ts:191-192`
  - Copy de xuat vs Risk: `phase-03-frontend-teaching-copy.md:32-36,71`
- **Suggested fix:** Bo success "body placeholder yeu cau so lieu" hoac **sua** body placeholder (pham vi phai ghi ro). Verify `/submit/$questionId` + custom. Copy fallback dung cau Risk: "2 cau, them cau 3 chi khi con 1 dac diem".

## Finding 9: `buildGenerationRules` vao guide scaffold — 30 tu VI vs essay rules

- **Severity:** Medium
- **Location:** Phase 2 buoc 3 overviewHint; Phase 1 feature pick "khong duplicate 4-type"
- **Flaw:** `buildTask1GuideSystemPrompt` nhung **toan bo** essay generation rules (`:17`) vao prompt hint ≤30 tu VI (`:24,33`). Sau Phase 1, guide model nhan "160 words / 4 paragraphs / 2-3 sentences / no figures" — khong phai hop dong hint. `overviewHint` 30 tu de nhet 1 so de ngan. Feature pick Phase 1 "mirror matrix" nam o essay rubric; matrix that nam Phase 2. Hai noi co the lech (similarities/differences chi Phase 2).
- **Failure scenario:** Guide emit overviewHint 25 tu + `54%` de cu the. Zod chi `min(1)` (`writing-question-contracts.ts:154-157`) — **khong** cam so. Sample neo hint → Finding 4. Process: Phase 1 rubric no-figures vs matrix cu "number of stages" neu Phase 2 chua sua.
- **Evidence:**
  - Inject: `writing-guide-task1-system-prompt.ts:17,24,33,38-43`
  - Zod khong lint so: `writing-question-contracts.ts:154-157`
  - Sample neo hint: `sample-essay-prompt-builder.ts:79`
- **Suggested fix:** 1 dong overviewHint "name features, never quote figures" (Phase 2) **va** test guide system `doesNotMatch` `%` / "number of stages" digit. Khong rely `buildGenerationRules` de day hint. Can nhac **khong** inject full essay rules vao guide (vuot scope — it nhat test no-figures + count-words).

---

## Plan claims da verify (khong phai finding)

- `IELTS_WRITING_FRAMEWORK_VERSION` / `GUIDE_SCHEMA_VERSION` hien `2026-08-15-v1` / `2026-08-15-v2` — dung.
- `grading-rewrite-cache.ts` khong doc version — dung.
- Sweep (a) `:181` "supported by data" — dung.
- Task 2 snapshot `:388-445` + HARD LIMITS shared — dung; landmine tach `isTask1` dung huong.
- Fixture validator `:34-35` qualitative — dung; van pass lint hep (khong chung minh `5 stages`).

## Unresolved questions

- Owner chap nhan `5 stages` digit fail bang pattern rieng, hay chap process digit van pass?
- `per cent` / bare `peaked at 80` / word-number percent: cam hay cho?
- Phase 1 duoc phep merge rieng khong, hay bat buoc 1 PR voi Phase 2?
- Sample fail-closed (503) vs legacy fallback — ai chot?

---

Status: DONE
Summary: 9 findings (2 Critical, 5 High, 2 Medium). Plan sai hop dong shared (validator/rules/repairs), lint khong implement duoc decision `5 stages`, caller `extractStructureIssueCodes`/eval regex/taxonomy bi bo. Success sample/grader/body khong khop code.
Concerns/Blockers: Khong cook Phase 1 mot minh. Chot lint spec + caller list (3 registry) truoc implement.
