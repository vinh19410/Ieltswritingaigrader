# Redteam — Failure Mode Analyst + Flow Tracer

Date: 2026-08-16  
Target: `plans/260816-2012-task-1-overview-qualitative-no-figures/`  
Stance: Murphy. Plan review, not code. Claims grep-verified.

## Code Review Summary

### Scope
- Files: `plan.md`, `phase-01-start.md`, `phase-02-guide-grading-rewrite-coaching.md`, `phase-03-frontend-teaching-copy.md`
- LOC: plan ~90 + phases ~280
- Focus: call path GET sample lazy regen, GET guide version gate, rewrite parse→validate→repair (max 2 provider), rewrite cache hit
- Scout findings: sourceHash ăn `writingGuideDigest`; sample fail → legacy `sampleEssay`; `TASK_1_GENERATION_RULES` inject 4 surface; prewarm refuse `NODE_ENV=production`; FE prefetch sample khi chọn câu

### Overall Assessment
Plan khóa đúng ý owner (2-3 câu + no-figures) nhưng **sai về runtime**. Nó mô hình 1 cache miss + 1 repair + prewarm optional. Code thật: phase 1 một mình phá grading/rewrite prompt; sample miss neo guide cũ rồi fallback đúng bài screenshot; phase 2 bump guide đốt lại toàn bộ sample; prewarm không chạy được trên prod; rewrite học viên (overview có số) cháy 2 call rồi 500. Ship phase 1 riêng = production incident. Ship 1+2 cùng cửa sổ vẫn burst 4 provider call/câu vì FE prefetch cả guide lẫn sample.

### Traced call paths (verified)

**A. GET sample lazy regen**

```
GET /writing-questions/:id/sample-essay
  controller.ts:86-99
  → SampleEssayService.getOrGenerateSampleEssay :25-47
  → currentEntry :50-53   # version key + sourceHash ONLY; không re-validate
  → miss → SampleEssayFrameworkService.generateOnDemand :59-62
     → enqueueGeneration inFlight[questionId:version] :81-88  # process-local
     → generateEntry :137
        → Promise.allSettled(getOrGenerateGuide, collocations) :152-156
           # guide reject → THROW; không gen essay
        → re-read doc; currentEntry lại :165-168
        → runValidatedWritingGeneration initial|repair :176  # max 2 provider
           validate = parseGeneratedSampleEssay
             → validateWritingStructure(generationMode:true) :59
        → $set sampleEssayFrameworks[version] :224-241
  catch :41-45
    → nếu có question.sampleEssay: SERVE LEGACY (không 503)
    → else rethrow → controller 503 :97-98
```

**B. GET guide version gate**

```
GET /writing-questions/:id/writing-guide
  controller.ts:54-67
  → getOrGenerateGuide :83
  → hit chỉ khi writingGuide.version === GUIDE_SCHEMA_VERSION :102-108
  → miss → generateAndPersistGuide inFlight[questionId] :240-252
     → runValidatedWritingGeneration :270  # max 2
     → parseGeneratedWritingGuide :289
        # JSON/zod/script/parity — KHÔNG lint số, KHÔNG đếm câu
     → $set writingGuide {sections, generatedAt, version} :324-330  # 1 slot
  throw → controller 503 :62-66  # KHÔNG stale fallback
```

**C. Rewrite parse → validate → repair (max 2)**

```
generateFullEssayRewrite
  → resolveGradingRewriteCache :78   # xem D
  → miss → generateValidatedGradingRewrite
     → runValidatedWritingGeneration :73  # initial + 1 repair
     → callModel: buildFullEssayRewritePrompt + OpenAI, wall 90s :21,75-78
     → validate: parseGeneratedRewriteResponse(..., {enforceFramework:true}) :109-113
        JSON → zod → roles → headings →
        validateWritingStructure (không generationMode) :89-107
        residual ≠ reported_word_count_mismatch → framework_structure
        + 10 collocation verbatim
     → issues = [result.reason] 1 string :119
     → extractStructureIssueCodes substring STRUCTURE_ISSUE_CODES :36-43
     → describeWritingStructureRepairs
  persist rewriteFrameworkVersion :153  # field CHẾT — cache không đọc
```

**D. Rewrite cache hit**

```
resolveGradingRewriteCache :23-81
  fullEssayRewrite string + split paragraphs + 10 collocations match
  + upgradedBands + wordCount
  → return response
  KHÔNG đọc rewriteFrameworkVersion
  KHÔNG đọc IELTS_WRITING_FRAMEWORK_VERSION
  KHÔNG chạy validateWritingStructure
```

### Critical Issues

#### 1. Phase 1 GET sample phục vụ đúng bài screenshot — risk "503" là bịa
**Severity:** Critical  
**Evidence:** `sample-essay.service.ts:41-45`, `sample-essay.service.test.ts:95-116`, `sample-essay-framework.service.ts:145-156`, `sample-essay-prompt-builder.ts:79`, `writing-guide-task1-system-prompt.ts:42`, `phase-01-start.md:107`

Phase 1 bump `IELTS_WRITING_FRAMEWORK_VERSION` → `currentEntry` miss. Gen essay **bắt buộc** `getOrGenerateGuide` trước. Phase 1 **không** bump `GUIDE_SCHEMA_VERSION` → guide cũ hit. Guide process vẫn dạy "number of stages"; ANCHORING bảo overviewHint quyết định overview. Model copy số từ guide/visual vào overview → lint mới fail → 1 repair. Fail tiếp: `catch` serve `question.sampleEssay` (legacy pre-framework). Đó là bài concerts/festivals `around 54%`.

Phase 1 risk viết "Signal: sample 503". Sai. 503 chỉ khi **không** có legacy. Prod đã có legacy (đó là lý do có screenshot). User thấy bài cũ, `generatedAt` cũ, tưởng cache miss đã regen.

Sửa: phase 1 không ship một mình. Gen sample chỉ sau guide mới. Fail → 503 hoặc giữ framework entry cũ cùng key, **cấm** fallback legacy cho Task 1 sau bump. Test: mock guide cũ có "54%" + lint mới → không được return legacy overview có `%`.

#### 2. `writingGuideDigest` đốt sample hai lần — plan đếm 1 miss
**Severity:** Critical  
**Evidence:** `sample-source-identity.ts:32-42`, `sample-essay.service.ts:50-53`, `sample-essay-framework.service.ts:152-156,165-168`, `writing-guide.service.ts:102-118`, `plan.md:42,60`, `phase-01-start.md:30`, `phase-02-guide-grading-rewrite-coaching.md:31`

`createSampleSourceHash` hash `writingGuide` (cả `generatedAt`). Researcher đã ghi (`researcher-2026-08-16-task1-overview-generation-surfaces.md:117`). Plan vẫn: phase 1 bump framework, phase 2 bump guide, "GET sample miss cache" một lần.

Ship tách:
1. Phase 1: mọi sample miss version → gen neo **guide cũ** → persist `2026-08-16-v1`.
2. Phase 2: mọi guide miss version → `$set writingGuide` mới → hash đổi → sample `currentEntry` miss **lần 2** → gen lại cả fleet.

Ship cùng cửa sổ: 1 lần nhưng 4 provider call/câu (guide ≤2 + sample ≤2). FE prefetch **cả hai** khi chọn câu (`EssaySubmission.tsx:147-149`, `writing-guide-panel.tsx:29`, `server-state-query-options.ts:33-55`). Không phải "ai bấm xem sample".

Sửa: một deploy, **guide bump trước / cùng** sample. Prewarm bắt buộc theo thứ tự guide → sample (service đã làm `learning-content-prewarm.service.ts:155-175`). Cấm cook/merge phase 1 lên `develop` trước phase 2.

#### 3. Phase 1 "không sửa grading/rewrite/guide" — sửa `TASK_1_GENERATION_RULES` là sửa cả ba
**Severity:** Critical  
**Evidence:** `ielts-writing-framework.ts:17-24,30-44,47-49`, `grading-prompt-builder.ts:181,343`, `grading-rewrite-prompt-builder.ts:260,278,288-290`, `writing-guide-task1-system-prompt.ts:17`, `phase-01-start.md:31,82`

`buildGenerationRules` inject:
- sample prompt
- rewrite "Canonical generation framework" `:278`
- guide Task 1 system `:17`
- grading coaching qua `buildFeedbackCoachingGuidance` `:343`

Phase 1 đổi overview 2-3 + no-figures trong rubric. Cùng request grading vẫn `(a) supported by data` (`:181`). Cùng rewrite vẫn "preserve all data… Keep all the data points the student chose" (`:260`) + HARD LIMITS "overview exactly 2" (`:290`).

Plan.md:60 "Ship phase 1+2 cùng cửa sổ" là prose. Phase 1 file list **cấm** sửa grading/rewrite. Cook phase 1 merge `develop` → API auto-deploy `main` (`deployment-guide.md:44-55`) = grader tự mâu thuẫn + rewrite prompt tự mâu thuẫn + validator đã reject figures.

Sửa: gộp phase 1+2 một PR. Hoặc feature-flag validator figure-lint cho đến khi sweep (a) + rewrite exception land. Phase 1 test phải fail nếu `buildFeedbackCoachingGuidance('task1')` đổi mà `TASK_1_FEEDBACK_GUIDANCE` (a) chưa đổi — hiện không có test đó.

#### 4. Rewrite miss-cache: học viên để số ở overview → cháy 2 call → 500
**Severity:** Critical  
**Evidence:** `grading-rewrite.service.ts:78-85,121-132`, `grading-rewrite-generation.ts:21,73,109-119`, `grading-generated-rewrite-response.ts:89-107`, `grading-rewrite-prompt-builder.ts:15-24,260`, `plan.md:40,74`

Plan chấp nhận rewrite **cũ** stale. Im lặng về path **mới**.

Học viên Task 1 thường nhét `%` vào overview (đúng bug đang sửa). Cache miss (submission mới, collocation cache hỏng):
1. Prompt vẫn "Keep all the data points and comparisons the student chose" cho đến khi phase 2 tách xong — và exception "generalize overview" đấu với câu đó.
2. `enforceFramework:true` → `overview_specific_figures` → `framework_structure`.
3. Repair 1 lần. `extractStructureIssueCodes` chỉ nhận code trong `STRUCTURE_ISSUE_CODES` (`:15-24`). Phase 1 thêm code validator, phase 2 mới thêm list rewrite. Window lệch = repair **không** nhận figure issue (generic default).
4. Call 2 fail → `RewriteGenerationException`. Legacy fallback chỉ khi metadata thiếu (`:122-126`), không khi structure fail trên gen mới.

Quota/token cháy, user 500. Plan success "Rewrite mới: overview generalize" không có test fail-closed / rate.

Sửa: phase 2 **phải** land cùng validator. Tách `isTask1` **trước** lint. Test: essay overview `around 54%` + body có số → rewrite ok, overview không `%`, body giữ số. Test: 2 call vẫn còn `%` → error typed, không treo 90s im lặng. Cân nhắc không enforce figure-lint trên rewrite cho đến khi prompt exception ổn định (lint sample/guide trước).

### High Priority

#### 5. Prewarm "sau deploy, optional" không chạy được trên prod
**Severity:** High  
**Evidence:** `learning-content-prewarm.service.ts:52-57,129`, `README.md` prewarm local-only, `docs/deployment-guide.md:24,55`, `phase-01-start.md:109`, `phase-02-guide-grading-rewrite-coaching.md:73,89`

`assertLocalOnlyRun()` throw nếu `NODE_ENV=production`. Deploy job chỉ `/health` + `/version`. Lịch sử ~762 câu, incident 503 sample (`plans/reports/debug-260814-1032-sample-essay-503.md`). Guide miss = **503**, không stale (`writing-guide.service.ts:102-118` + `controller.ts:62-66`).

Phase 2: "optional", "không chạy trong cook nếu không có key". = prod 100% lazy burst. Task 2 guide cũng regen vì một string version (`phase-02:89` "đã chấp nhận") — user Task 2 trả 20-60s hoặc 503 vì Task 1 wording.

Sửa: runbook cụ thể: laptop `NODE_ENV` ≠ production, `MONGODB_URI` trỏ prod, dry-run đếm, `--apply --task task1` trước, rồi full. Hoặc bỏ guard cho operator flag. Prewarm **blocker** ship, không optional. Pause auto-deploy đến khi dry-run `wouldGenerate` = 0.

#### 6. Lint spec ≠ test; model đi vòng regex trong 1 repair
**Severity:** High  
**Evidence:** `phase-01-start.md:65-71,93`, `plan.md:37`, `ielts-writing-structure-validator.ts:107-108`, researcher surfaces `:12,261`

Allowlist rồi bắt: `%` / `\d+\s*percent` / million|billion / currency+digit / hedge+digit. Test bắt `"5 stages" fail`. Pattern **không** match `5 stages`. Researcher đã cảnh hard digit-ban FP đúng `5 stages` / `three times`.

Lọt: `54 per cent` (IELTS British), `3 times`, `2.5`, `fifty-four percent`, `a fifth`, `US$20` (currency regex chưa viết), `20,000` không đơn vị. Screenshot `around 54%` / `just over 20%` thì dính. Model repair một lần đổi thành `just over one fifth` / `around fifty-four percent` → pass, overview vẫn là số.

Sửa: bỏ test `5 stages` **hoặc** thêm pattern ` \d+ stages` có chủ đích (không `\d` trần). Thêm `per cent` / `percentage points`. Test paraphrase: `around fifty-four percent` phải fail nếu đó là mục tiêu owner. Ghi rõ: lint = safety net hẹp, không phải đảm bảo qualitative.

#### 7. Repair budget 1 + nhiều issue + collocation sau strip
**Severity:** High  
**Evidence:** `validated-writing-generation.ts:58-100`, `sample-essay-model-output.ts:59-60`, `sample-essay-framework.service.ts:190-193`, `grading-generated-rewrite-response.ts:110-123`, `phase-01-start.md:107`

`runValidatedWritingGeneration` = initial + 1 repair, rồi throw. Sample validate trả **mọi** code (`overall_sentence_count` + `overview_specific_figures` + `collocation_usage`). Plan: một instruction xử lý cả hai, không thêm retry. Thiếu: collocation verbatim ≥3 (`MIN_VERBATIM_COLLOCATIONS=3`). Overview từng chứa "accounted for 54%" — strip số có thể mất phrase → issue thứ 3 trong cùng repair.

Rewrite: 10 collocation phải substring essay. Strip `%` khỏi overview → phrase cache/`% of respondents` miss → `collocation_mismatch` (không phải figure) → classify vào bucket collocation, **không** figure repair. Lần repair cuối sửa phrase, overview có thể vẫn còn số.

Sửa: test multi-issue: 4 câu + `around 54%` + collocation yếu. Nếu 1 repair không đủ, đừng ship lint vào `enforceFramework` rewrite cùng lúc sample. Monitor `validationOutcome=invalid` + leftover `overview_specific_figures` trước khi gọi xong.

### Medium Priority

#### 8. Rollback guide = burst lần 2; sample rollback được, guide không
**Severity:** Medium  
**Evidence:** `writing-guide.service.ts:39-43,102-108,324-330`, `ielts-writing-framework.ts:3`, `sample-essay.service.ts:34-36`

Sample cache là map theo version. Rollback binary `2026-08-15-v1` → hit entry cũ. Guide là **một** field `writingGuide.version`. Sau bump, slot = `2026-08-16-v1`. Rollback `GUIDE_SCHEMA_VERSION` → mọi doc miss → regen lại cả fleet về rubric cũ. Plan không có rollback. Deploy API auto trên `main`.

Sửa: ghi rollback: không revert GUIDE const nếu slot mới đã ghi; hoặc giữ serve stale khi version lùi (so sánh allowlist). Sample không cần. Cấm revert contracts package một mình.

#### 9. FE prefetch + staleTime 5 phút + phase 3 song song = mixed contract
**Severity:** Medium  
**Evidence:** `EssaySubmission.tsx:147-149,247-254`, `server-state-query-options.ts:9-12,48-55`, `phase-03-frontend-teaching-copy.md:18`, `plan.md:58`

Chọn câu → prefetch sample + load guide. Phase 3 phụ thuộc 1, **song song 2**. FE copy "không số" + API guide cũ quote số + sample legacy `%`. Sample client cache 5 phút: sau deploy user vẫn thấy overview cũ. `handleSampleToggle` success **invalidate** guide — sau phase 2 đây là refetch thừa (hit); trong window phase 1 đây là guide cũ cạnh sample "mới" (hoặc legacy).

Sửa: phase 3 sau phase 2. Hạ claim "verify /submit" thành phụ thuộc guide version mới. Cân nhắc không prefetch sample khi framework version vừa bump (đắt).

#### 10. `shouldRequireExpansion` biến overview 4 câu thành "thêm chữ"
**Severity:** Medium  
**Evidence:** `grading-rewrite-prompt-builder.ts:69-71,326-328`, `phase-02-guide-grading-rewrite-coaching.md:43,64`

Plan đúng: đừng thêm `overview_specific_figures` vào expand. Vẫn: `overall_sentence_count` ∈ expand regex. 2-3 cho phép câu 3 → model hay viết 4. Repair: "Expand to at least 160 words" trong khi cần **cắt** câu. 1 repair, sai hướng, rồi fail (finding 4).

Sửa: expand chỉ `word_under_min` / `empty_paragraph`. Overview count → "cut to 2-3", không expand.

### Edge Cases Found by Scout
- `SampleEssayService.currentEntry` không parse lại — entry cùng version + hash cũ (có số) sống mãi nếu quên bump.
- `parseGeneratedWritingGuide` không lint `overviewHint` — guide mới vẫn quote `54%` → sample neo số (finding 1 lặp sau phase 2).
- inFlight process-local; 1 replica VPS thì ổn, scale API là N× gen.
- Persist sample optimistic `prompt/imageUrl`; persist guide không. Hai replica last-write-wins.
- Task 2 snapshot chứa literal Task 1 "preserve all data" + "overview exactly 2" (`grading-rewrite-prompt-builder.task2-prompt-snapshot.json`). Phase 1 đụng `TASK_1_GENERATION_RULES` không vỡ snapshot; đụng dòng 260/290 không tách `isTask1` thì 4 test đỏ — plan phase 2 đúng, phase 1 không được "sửa nhẹ" HARD LIMITS.
- Band 6 official "supported using figures/data" (`grading-prompt-builder.ts:23`) giữ verbatim — model vẫn có thể Band 5 overview không digit dù (a) đã sửa. Plan nhận; không có eval gate (out of scope 260723 p4).
- `rewriteFrameworkVersion` ghi không đọc — sau này muốn invalidate phải thêm check; plan "không force-invalidate" khóa cửa.

### Positive Observations
Không. Research đã chỉ sourceHash + legacy fallback + inject 4 surface; plan bỏ qua cả ba.

### Recommended Actions
1. Gộp phase 1+2 một PR/deploy. Cấm merge phase 1 lên `develop`.
2. Cấm fallback `sampleEssay` legacy cho Task 1 sau bump version; fail = 503.
3. Prewarm guide→sample **blocker** ship; đừng gọi lệnh local-only như mitigation prod.
4. Figure-lint rewrite chỉ sau khi `isTask1` tách + test học viên overview có `%`.
5. Sửa lint/test `5 stages` / `per cent`; đừng pretend regex = qualitative.
6. Viết rollback guide (single-slot).
7. Phase 3 sau phase 2.

### Metrics
- Type Coverage: n/a (plan)
- Test Coverage: plan test không cover fallback legacy, sourceHash cascade, rewrite student-figures, prewarm prod guard
- Linting Issues: n/a
- Plan claims sai: "sample 503" (`phase-01:107`); "không sửa grading/rewrite/guide" (`phase-01:82`); "1 GET sample miss" (`plan.md:42`); prewarm sau deploy (`phase-02:73`)

### Unresolved Questions
- Prod còn bao nhiêu câu published Task 1 vs Task 2 hôm nay (762 là số cũ)?
- Operator có `MONGODB_URI` prod từ máy local không? Nếu không, prewarm = không tồn tại.
- Owner có chấp nhận rewrite 500 khi overview học viên có số, hay nới lint rewrite?
- `5 stages` cấm hay exception? Plan và researcher mâu thuẫn.

### Plan task status (không sửa plan file)
- Phase 1/2/3: pending — **không** recommend cook. Chặn đến khi finding 1-5 có chỗ trong phase.
- 260723 bị block: giữ; đừng để hai plan đụng `overall_sentence_count` / "đúng 2 câu" song song.

---

Status: DONE  
Summary: Plan vỡ ở fallback legacy, sourceHash đốt sample 2 lần, phase 1 lén đổi grading/rewrite, rewrite học viên cháy budget, prewarm không chạy prod.  
Concerns/Blockers: Cấm ship/cook phase 1 riêng. Gộp 1+2 + prewarm thật + cấm legacy fallback.
