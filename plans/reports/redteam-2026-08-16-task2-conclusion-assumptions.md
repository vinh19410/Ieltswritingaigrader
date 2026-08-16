# Red-team: Assumption Destroyer — Task 2 missing conclusion plan

Target: `plans/260816-2032-task-2-missing-conclusion/` (`plan.md`, `phase-01-start.md`, `phase-02-sample-public-parse-on-read.md`)
Posture: hostile. Moi claim load-bearing coi la sai den khi source chung minh. Khong lint/build. Fact-check Light: 5 claim/phase.
Date: 2026-08-16

## Code Review Summary

### Scope
- Files: 3 plan files + surfaces/conventions reports + live API/FE cited
- LOC: plan ~260 dong; scout ~15 source files
- Focus: assumption pha vo — screenshot surface, `doc.task`, 4 cua, generate persist, parse-on-read sua live `2026-08-15-v2`, Phase 2 full parser vs catch hien tai
- Scout findings: write-path khong the persist Task 2 3-part + v2; parse-on-read dung cung `task` nen cung mu; Phase 2 copy full `validateWritingStructure` (word/sentence) len public GET

### Overall Assessment
Plan dung ve *co che* version-only serve (4 if + 2 prewarm short-circuit that). Nhung premise "screenshot = cache 3-part v2" va "parse-on-read khong bump sua live" khong dung voi write-path. Phase 2 mo rong public GET tu id-check sang generation validator — fleet regen / 503 mau 4-part dang serve.

### Fact-check (Light)

**Phase 1 — 5 claim**

| Claim | Verdict | Evidence |
|---|---|---|
| Gate version-only `writing-guide.service.ts:99-108,123-135,182-194` | PASS | if tai `102`, `135`, `182`, `194` |
| Parser + `hasTask2Framework` `:23-68,88-101` | PASS | `writing-guide-model-output.ts` dung dong |
| Prewarm short-circuit `:158-160,:202` + fixture `:101,:184` `sections: []` | PASS | `learning-content-prewarm.service.ts` / `.test.ts` |
| Invert lock `:74-97` serve generic 1-section | PASS | `writing-guide.service.test.ts:82` `kind: 'generic'` + version hien tai |
| Static `Task2Guide` Conclusion `:443-445` | **FAIL** | `443-445` = Body 1. Conclusion = `450-452`. Path that: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` |

**Phase 2 — 5 claim**

| Claim | Verdict | Evidence |
|---|---|---|
| `currentEntry` hash-only `:50-54` | PASS | `sample-essay.service.ts:50-54` |
| `toResponse` truoc `try` `:35-36` → 503 `:94-98` | PASS | service `36` roi moi `try` `39`; controller `94-98` |
| Framework `currentEntry` da parse `:249-255` | PASS | `sample-essay-framework.service.ts:249-255` |
| Legacy catch `:41-45` khong wrap — `toResponse` nuot generate error | PASS | `if (question.sampleEssay) return this.toResponse(...)` khong inner try |
| Collision `260816-2012` sua cung `writing-guide.service.ts` | **FAIL** | 2012 phase-02 **khong** list file do. Collision that: `sample-essay.service.ts` + `validateWritingStructure` |

Khong tim thay cua version-only thu 5. 6 if: service `102/135/182/194` + prewarm `158/202`. `getOrGenerateGuide` caller khac (`sample-essay-framework.service.ts:153`) di qua cua 1 sau Phase 1.

---

## Finding 1: Write-path khong the tao cache Task 2 3-part + v2 — parse-on-read sua state khong ton tai
- **Severity:** Critical
- **Location:** plan.md Overview + Design decision; Phase 1 Requirements "Task 2 intro+body×2+paraphrasing + GUIDE_SCHEMA_VERSION → regen"
- **Flaw:** Writer duy nhat cua `writingGuide` la `generateAndPersistGuideUncached`, chi `$set` **sau** `parseGeneratedWritingGuide` ok. `hasTask2Framework` doi `conclusion === 1`. Importer khong ghi cache. Migrate denylist `writingGuide`. Khong admin path. Moi doc `task === 'task2'` + `version === '2026-08-15-v2'` **phai** da qua parser — khong the thieu `kind: conclusion`. Plan + surfaces report tu nhan khong query Mongo / khong co file screenshot. `plan.md` Open questions = None — dong 3 cau research chua tra loi.
- **Failure scenario:** Cook implement 8 file parse-on-read. GET Task 2 v2 5-part van hit. Screenshot van 3 khoi. Khong doc nao regen. Success criteria "3-part + version hien tai → regen" xanh tren fixture tu tao, khong tren prod.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:289-331` (parse roi moi `$set`); `apps/api/src/writing-questions/writing-guide-model-output.ts:61-63,88-101`; `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts:69-76`; `apps/api/src/writing-question-importer/build-writing-question-document.ts:27-49` (khong `writingGuide`); `plans/reports/researcher-2026-08-16-task2-missing-conclusion-surfaces.md:170-182,183-186`
- **Suggested fix:** Query prod: count Task 2 `writingGuide.version === '2026-08-15-v2'` ma `sections.kind` khong co `conclusion`. Neu 0 — dung Phase 1 lam mitigation screenshot. Xac minh pixel screenshot (badge, so heading, fold) truoc khi cook.

## Finding 2: `hasTask2Framework` chi chay khi `task === 'task2'` — dung dieu kien ma dirty cache *co the* duoc persist
- **Severity:** Critical
- **Location:** Phase 1 Architecture `isCachedWritingGuideCurrent(task, sections)` + helper `isFreshGuide` dung `doc.task`
- **Flaw:** `parseGeneratedWritingGuide` skip parity neu `task !== 'task2'` (`===` chat). `WritingGuideService` go `task: string`. List API **cast** `doc.task as 'task1' | 'task2'` — khong validate. Neu generate luc `task` lech (`'Task 2'`, missing, typo), parser khong doi conclusion → persist 3-part + stamp v2. Read-path dung **cung** `doc.task` → van skip `hasTask2Framework` → van serve. Day la *duy nhat* shape application code co the persist ma van "thieu conclusion".
- **Failure scenario:** Doc `task: 'Task 2'` (raw import / legacy) + intro/body/body/paraphrasing + v2. Zod tung section pass. `isCachedWritingGuideCurrent` return true. GET van 3-part. "Theo de bai" van thieu Conclusion. Test fixture `task: 'task2'` khong bat.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-model-output.ts:61-66`; `apps/api/src/writing-questions/writing-guide.service.ts:33,69`; `apps/api/src/writing-questions/writing-questions.service.ts:86`; Phase 1 helper `isCachedWritingGuideCurrent(doc.task, ...)`
- **Suggested fix:** Treat unknown/`task2`-like nhu Task 2 cho parity, hoac reject unknown task o parser. Test fixture `task: 'Task 2'` + 3-part + v2 → miss. Khong tin enum tren Mongo.

## Finding 3: Screenshot 3 khoi + "Theo de bai" khop below-fold / 22% pane hon cache leak
- **Severity:** High
- **Location:** plan.md Overview "Screenshot submit (guide Theo de bai) = Intro + Body 1 + Body 2, khong Conclusion"
- **Flaw:** Badge "Theo de bai" = `guide && !error` — cache hit, khong phai fallback. AIGuide 5 kind: Intro + Body×2 (Idea/Explain/Example/Effect) + Conclusion + Paraphrasing. Guide pane `ScrollArea`, width 22% viewport (`>=1024`). 1024×0.22 = 225px < 272px container query → label **stack** → body rat cao. Conclusion nam duoi fold. Static Conclusion **khong** o `:443-445` (do la Body 1). Alternatives research liet ke roi plan vut: sample o Conclusion rong (`getDefaultSections` luon 4 slot), revision 3 item, Task 1 (dung la khong C), skeleton 4 block (nhung skeleton **khong** badge "Theo de bai").
- **Failure scenario:** User chup 3 heading dau tren pane hep. Cook "fix" cache. Deploy. Screenshot tai tao y het tren doc 5-part hop le. Owner bao bug van con.
- **Evidence:** `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:51-52,99-114,161-178,213-237,265-276,450-452`; `apps/web/src/app/components/essay-submission/essay-submission-layout.ts:10-33`; `apps/web/src/app/components/essay-submission/structured-essay-form.tsx:36-41`; `plans/reports/researcher-2026-08-16-task2-conclusion-ielts-conventions.md:176-182`
- **Suggested fix:** Doi screenshot / scroll-to-Conclusion tren live. Neu heading Conclusion co trong DOM — dung Phase 1. Neu muon "luon thay C" — FE sticky/anchor, khong parse-on-read.

## Finding 4: Phase 2 `currentEntry` copy full `parseGeneratedSampleEssay` = generation validator tren moi public GET
- **Severity:** Critical
- **Location:** Phase 2 Architecture + step 2; Requirements "thieu id hoac content rong = parse fail"
- **Flaw:** Public `toResponse` hom nay chi `normalizeSampleEssaySections` (4 id + non-empty). `parseGeneratedSampleEssay` con goi `validateWritingStructure({ generationMode: true })`: Task 2 word 210–300, intro dung 2 cau, body 4–7 cau. 4-part **co** conclusion nhung ngan / sai sentence count hien **serve 200**. Sau Phase 2 → miss → `generateOnDemand`. Write-path sample cung chi persist sau parse — 3-part + version hien tai cung kho ton tai (cung class Finding 1). Over-gate sua 503 gia dinh bang cach pha GET dang on.
- **Failure scenario:** Sample 4-part, conclusion day, 205 tu hoac body 3 cau. Hash dung. Hom nay 200. Sau land: `currentEntry` undefined → AI call. Gen fail (cung validator) → 503 hoac legacy. Fleet regen khong bump version — dung thu plan tranh.
- **Evidence:** `apps/api/src/writing-questions/sample-essay.service.ts:36,56-69`; `apps/api/src/writing-questions/sample-essay-model-output.ts:30-35,40-61`; `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts:77-114`; Phase 2 snippet `parseGeneratedSampleEssay(...).ok ? entry : undefined`
- **Suggested fix:** Gate hep: `normalizeSampleEssaySections` trong try, fail → miss. **Khong** keo word/sentence vao read. Test 4-part ngan van hit; 3-part miss + `generateOnDemand`.

## Finding 5: Sua guide persist → vo `sourceHash` sample — fleet essay regen; Phase 2 "1 AI call" sai
- **Severity:** High
- **Location:** Phase 1 Risk "GET dau = 1 AI call"; Phase 2 Risk "`generateOnDemand` … 1 AI call"
- **Flaw:** `createSampleSourceHash` digest **toan bo** `writingGuide`. Moi `$set` guide moi (3-part, Task 1 lech scaffold, `non_vi_script` gom `\p{Cf}`) doi hash. Sample 4-part tot thanh miss. `generateOnDemand` → `getOrGenerateGuide` truoc (`guide failure still throws`) roi moi gen essay. Mot GET sample tren doc "ban" = 2 AI. Plan chap nhan full parser regen Task 1 — moi Task 1 lech title/`visualType` keo theo 1 sample AI. Tranh bump framework de khong fleet-regen sample, roi gay cung hieu ung qua hash.
- **Failure scenario:** 40 Task 1 cache title `Body1` (khong space). First GET guide → regen guide → sample hash miss. User bat sample → AI #2. Token >> "chi doc hong conclusion".
- **Evidence:** `apps/api/src/ielts-writing-framework/sample-source-identity.ts:27-42`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:145-156`; `apps/api/src/writing-questions/writing-guide-script-check.ts:15-16,30-51`; Phase 1 "full parser co the regen cache Task 1 lech scaffold — chap nhan"
- **Suggested fix:** Doi token: N guide miss × (1 guide + 1 sample). Thu hep predicate guide (conclusion-only Task 2) neu van lam Phase 1. Phase 2 risk sua "1 AI" → "1–2, guide throw chan sample".

## Finding 6: `generateAndPersistGuide` khong dam persist / khong poison-pill — parse-on-read khong "repair" neu gen fail
- **Severity:** High
- **Location:** Phase 1 Risk "Fail gen → 503 → FE Task2Guide"; plan.md "parse-on-read … Invalid = miss + regen"; Success "khong bump van sua live `2026-08-15-v2`"
- **Flaw:** `runValidatedWritingGeneration` 1 repair roi throw. `updateOne` guide **khong** check `matchedCount` (sample thi check). Persist fail im — response nay tra 5-part, GET sau van 3-part (neu 3-part tung ton tai) → AI lap. `inFlight` chi gop concurrent, khong serial retry. `learning-content-prewarm` `assertLocalOnlyRun` — **khong** chay prod. Plan viet "Prewarm CLI khong phai mitigation prod" roi van de invert prewarm la success criterion P1.
- **Failure scenario:** Model/repair van thieu conclusion (hoac `non_vi_script` ZWSP). Moi page load = 2 provider call + 503. FE `retry: false` → "Huong dan chung" + Conclusion (fallback). Badge doi — "fix" UI, cache Mongo van ban, user ke tiep tra AI. Khong phai repair live v2.
- **Evidence:** `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:58-100`; `apps/api/src/writing-questions/writing-guide.service.ts:324-332` vs `sample-essay-framework.service.ts:224-245`; `apps/api/src/writing-questions/learning-content-prewarm.service.ts:52-57,149-160`; `apps/web/src/app/server-state-query-options.ts:33-45`
- **Suggested fix:** `matchedCount !== 1` → throw. Cap retry / khong regen vo han cung payload. Prod repair = GET lazy **hoac** bump (2012 da bump `2026-08-16-v1`). Dua prewarm ra khoi success user-visible.

## Finding 7: Collision 2012 ghi sai file; collision that nam validator + catch cung `sample-essay.service.ts`
- **Severity:** High
- **Location:** plan.md Cross-Plan; Phase 2 Risk "Plan 2012 doi fail-path Task 1 figure-lint | cung sample-essay.service.ts"; Phase 1 Risk "sua cung writing-guide.service.ts"
- **Flaw:** `260816-2012` phase-02 **khong** modify `writing-guide.service.ts` — chi bump `GUIDE_SCHEMA_VERSION` trong contracts + Task 1 prompt. Phase-01 2012 **co** sua `getOrGenerateSampleEssay` fail-path: Task 1 fallback chay figure-lint, dirty → 503; Task 2 giu legacy. Cung file + cung `catch` ma Phase 2 wrap. 2012 doi `validateWritingStructure` overview 2 → 2-3 + figure-lint. Phase 2 `currentEntry` go **chinh** ham do — sau 2012, moi sample Task 1 overview co so (bug 2012) bi public GET parse-miss + regen, ke ca khi 2012 chua bump xong (2012 hold bump den cuoi PR gop).
- **Failure scenario:** Land plan nay truoc. `currentEntry` = validator cu (overview dung 2 cau). Sample T1 3-cau overview → miss + AI. Roi 2012 doi validator + wrap catch khac. Rebase conflict tren 15 dong catch. Neu 2012 land truoc (bump v2→`2026-08-16-v1`), Phase 1 "khong bump sua live v2" tro thanh dead — moi guide da stale theo version.
- **Evidence:** `plans/260816-2012-task-1-overview-qualitative-no-figures/phase-01-start.md:24-31,75` (`sample-essay.service.ts:25-53`); `phase-02-guide-grading-rewrite-coaching.md:50-54` (khong list `writing-guide.service.ts`); `plans/260816-2032-task-2-missing-conclusion/phase-01-start.md:132`; `phase-02-sample-public-parse-on-read.md:119-120`
- **Suggested fix:** Xoa claim "2012 sua writing-guide.service.ts". Sequence: hoac wait 2012 bump (Phase 1 guide tro thanh defense-in-depth), hoac merge catch 1 lan (wrap + T1 figure-lint). Phase 2 gate **khong** dung `validateWritingStructure` den khi 2012 freeze validator.

## Finding 8: Full parser tren read keo `non_vi_script` + `\p{Cf}` — regen cache tot
- **Severity:** Medium
- **Location:** Phase 1 "Cam check thieu conclusion only"; helper go full `parseGeneratedWritingGuide`
- **Flaw:** Script check bat moi glyph ngoai Latin/Common/Inherited **va** format (`\p{Cf}`: ZWSP, RLO…). Da bake vao cache luc ghi. Neu check them **sau** stamp v2 ma khong bump, moi guide co ZWSP (model hay chen) fail parse-on-read → regen fleet. `conclusionSectionSchema` `z.string()` khong `min(1)` — conclusion rong van `hasTask2Framework` true; khong phai class screenshot (heading van ra) nhung plan noi "full parser" nhu the du.
- **Failure scenario:** 200 guide v2 5-part, 1 ZWSP trong example. Deploy Phase 1. 200 GET dau = 200 AI + hash-invalidate sample (Finding 5).
- **Evidence:** `apps/api/src/writing-questions/writing-guide-script-check.ts:15-16,30-51`; `apps/api/src/writing-questions/writing-guide-model-output.ts:39-45`; `packages/contracts/src/writing-question-contracts.ts:116-120`; Phase 1 "Cấm check thiếu conclusion only"
- **Suggested fix:** Neu van parse-on-read: Task 2 chi dem `kind === 'conclusion'`. Script/zod/Task 1 scaffold giu luc **ghi**. Test: 5-part + ZWSP + v2 → **hit**, khong regen.

## Finding 9: Citation FE sai + "4 cua" dung nhung prewarm local khong sua screenshot
- **Severity:** Medium
- **Location:** Phase 1 Context links / Related Code / Success; plan.md "4 cua" + "Prewarm CLI khong phai mitigation prod"
- **Flaw:** `AIGuide` `:156-176` — function bat dau `:161`, conclusion `:176-178`. `Task2Guide` Conclusion **khong** `:443-445`. 4 cua version-only trong `WritingGuideService` + 2 if prewarm — du, khong cua 5. Nhung prewarm inventory/apply **khong** chay prod (`NODE_ENV=production` throw). Invert fixture `sections: []` chi khoa CLI local. User-visible repair = moi `getOrGenerateGuide` (va sample GET neu Phase 2). FE `staleTime` 30 phut — ke ca sua dung, screenshot cache client giu 3-part.
- **Failure scenario:** Reviewer/cook tin `:443-445` la Conclusion, sua nham Body 1. Success tick prewarm test — prod screenshot khong doi trong 30 phut.
- **Evidence:** `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:161-178,442-452`; `apps/api/src/writing-questions/writing-guide.service.ts:102,135,182,194`; `apps/api/src/writing-questions/learning-content-prewarm.service.ts:52-57`; `apps/web/src/app/server-state-query-options.ts:43-44`
- **Suggested fix:** Sua citation. Success user-visible chi GET/FE refresh. Prewarm = CLI hygiene, khong P1 screenshot.

---

### Edge Cases Found by Scout
- `task !== 'task2'` skip parity luc ghi **va** luc doc (Finding 2)
- Public sample 4-part fail word/sentence floors — hom nay 200, Phase 2 regen (Finding 4)
- Guide persist khong `matchedCount` (Finding 6)
- Guide `$set` vo sample `sourceHash` (Finding 5)
- `\p{Cf}` tren read (Finding 8)
- Guide pane 22% + stack `<272px` → Conclusion duoi fold (Finding 3)
- Sample toggle 5 phut stale 3-part (FE, out of scope nhung giai thich screenshot center)
- 2012 doi `validateWritingStructure` trong khi Phase 2 bind vao no (Finding 7)

### Positive Observations
- 4 if version-only + 2 prewarm dung nhu cited; khong cua stamp-only thu 5.
- Phase 2 dung: `toResponse` truoc `try` (`:36`) → 503 khong regen — bug path that trong code, ke ca khi prod 3-part hiem.
- Invert `writing-guide.service.test.ts:74-97` can neu van them parse-on-read (dang lock serve rac).

### Recommended Actions
1. **Block cook Phase 1** den khi co query Mongo hoac screenshot chung minh 3-part v2 `task==='task2'`.
2. Neu 0 doc dirty: khong parse-on-read guide. Xu ly fold / FE. Giu Phase 2 **hep** (normalize fail = miss), khong full `validateWritingStructure`.
3. Neu van parse-on-read: dem `kind===conclusion` khi task Task-2-like; khong full script/Task 1 tren read.
4. Sua collision note; sequence voi 2012 bump / catch.
5. `updateOne` guide check `matchedCount`. Doi token cascade sample.

### Metrics
- Type Coverage: n/a (plan review)
- Test Coverage: n/a
- Linting Issues: n/a
- Claims sampled: 10 (5/phase). Fail: 2 (FE `:443-445`; 2012 file overlap `writing-guide.service.ts`)

### Unresolved Questions
1. Prod: bao nhieu Task 2 `writingGuide.version==='2026-08-15-v2'` thieu `kind==='conclusion'`? `task` dung `'task2'`?
2. Screenshot: heading Conclusion co trong DOM duoi fold khong? Badge chinh xac "Theo de bai"?
3. Sample `2026-08-15-v1` 3-part co that (parser them sau, khong bump) hay chi 4-part fail sentence floors?
4. Land truoc hay sau `260816-2012` bump `2026-08-16-v1`?

---

Status: DONE
Summary: Premise cache-leak 3-part v2 mau thuan write-path; parse-on-read dung `doc.task` nen mu dung cho dirty persistable. Phase 2 over-gate public GET bang generation validator. Screenshot khop below-fold 22% pane hon cache.
Concerns/Blockers: Khong Mongo/screenshot — Phase 1 khong duoc cook nhu mitigation user-visible.
