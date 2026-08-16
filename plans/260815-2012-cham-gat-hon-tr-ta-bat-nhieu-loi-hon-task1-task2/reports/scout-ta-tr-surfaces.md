# Báo cáo trinh sát: các bề mặt code TA/TR strictness + lỗi inline phân loại TA/TR

## 1. Prompt builder — `apps/api/src/grading/grading-prompt-builder.ts`
- L4–10 `TASK_RESPONSE_DESCRIPTORS` (Task 2), L12–18 `TASK_ACHIEVEMENT_DESCRIPTORS` (Task 1) — đầy đủ band 4–9.
- L44–71 `SCORING_CALIBRATION_RULES`: "STRICT SCORING CALIBRATION" (L45); conditional cap TA/TR ở band ≤6 khi thiếu yêu cầu chính (L59); integer bands only + tie->lower (L71).
- L73–87 `ERROR_QUALITY_RULES` ("APPLY STRICTLY" L74): dedup span toàn cục (L76); diversity per criterion, taskResponse spread ở L82 (missing requirements, unsupported claims, position inconsistency, irrelevant content).
- L89–104 subCriteria keys: Task1 `relevanceToPrompt, keyDataSelection, depthOfIdeas, appropriatenessOfFormat, dataAccuracy, wordCount`; Task2 `relevanceToPrompt, positionClarity, ideaDevelopment, exampleQuality, wordCount`.
- L132–141 `TASK_1_FEEDBACK_GUIDANCE`: L138 quy tắc overview — chỉ raise MISSING_OVERVIEW khi thực sự thiếu overview.
- L155–177 `TASK_2_LOGIC_AND_SENTENCE_RULES`: L169 essay dừng ở claim+vague example → TR band ≤6; L177 TR ALIGNMENT (sentenceCorrections taskResponse phải hiện thực recommendedLogic chain).
- L197–229 `buildTask1ErrorInstruction()` — tự sinh khối taxonomy prompt từ `TASK1_ERROR_TAXONOMY` (single source of truth; thêm code mới tự động xuất hiện trong prompt).
- L238 tên criterion theo task; L315 system prompt "strict IELTS Writing examiner"; L368–378 Task 2 idea-depth guidance + 6 gap types (L378); L388–392 lỗi định tuyến criterion → taskResponse (L392); L496 "do not inflate unsupported high bands".

## 2. Task 1 taxonomy — `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`
- `ERROR_SEVERITY_RANK` L7–12 (critical=0 → low=3).
- grammaticalRange: `SVA` critical (L34), `TENSE` major (L41), `ARTICLE` major (L48), `PREPOSITION` minor (L55), `WORD_ORDER` major (L62), `COMPARISON_STRUCTURE` major (L73), `OTHER` low (L154, escape hatch gán criterion grammaticalRange).
- lexicalResource: `SPELLING` minor (L81), `WORD_FORM` minor (L88), `WORD_CHOICE` major (L95), `COLLOCATION` minor (L102).
- coherenceCohesion: `COHESIVE_DEVICE` minor (L110), `REFERENCING` minor (L117), `PARAGRAPHING` major (L124).
- taskResponse (TA): `MISSING_OVERVIEW` critical (L132), `NO_KEY_FEATURE` critical (L139), `DATA_INACCURACY` major (L146). → Chỉ 3 code TA; không có code cho mechanical recount, no data support, format appropriateness, opinion/commentary, irrelevant detail.
- Helpers: `deriveErrorCriterion` L171, `getDefaultSeverity` L181. Test: `task1-error-taxonomy.test.ts` cùng thư mục.

## 3. Server caps/validation trên errors[]
- `grading-response-validation.ts`: `SENTENCE_CORRECTIONS_MAX = 8` (L11), slice chỉ Task 2 (L153–155); Task 1 strip logicAnalysis/sentenceCorrections (L148–150), Task 2 strip paragraphFeedback (L152); `alignLogicAnalysisQuotesToEssay` L39–55 drop essayQuote không verbatim; taxonomy derivation TRƯỚC enforcement, chỉ task1 (L172–180); gọi enforcement L182–193. Không có cap số lượng errors[].
- `grading-error-normalization.ts`: `dedupeAlignedGrammarErrors` L41–86 (span normalize, winner = severity cao nhất, giữ slot đầu); `applyTask1ErrorCriterionDerivation` L98–118 (Task1-only: overwrite criterion theo taxonomy, fill severity chỉ khi model bỏ trống — model severity thắng default).
- `grading-band-scores.ts`: L8–17 `calculateOverallBand` = trung bình 4 criterion, round 0.5. KHÔNG có clamping/re-derivation band nào — strictness band hiện thuần prompt-driven.
- `grading.service.ts` L255–257: pipeline `alignGrammarErrorsToEssay` → `applyTask1ErrorCriterionDerivation` (chỉ task1) → `dedupeAlignedGrammarErrors`.
- `packages/contracts/src/grading-generated-response-enforcement.ts`: Task 2 chỉ yêu cầu ≥1 logicAnalysis + ≥1 sentenceCorrections (L42–53), KHÔNG đụng errors[]; Task 1: errorType bắt buộc (L59–65), severity bắt buộc sau fill (L67–72), critical/major phải rewrite span + explanation khác rỗng (L75–95).

## 4. Contracts — `packages/contracts/src/grading-contracts.ts`
- L129–134 `inlineErrorCriterionSchema` (4 giá trị, có `taskResponse`); L138 `errorSeveritySchema` (critical/major/minor/low).
- L141–150 `grammarErrorExampleSchema`: `criterion` BẮT BUỘC (L145); `severity` (L148) và `errorType` (L149) ĐỀU optional trong schema — cho cả 2 task; optionality theo task chỉ do enforcement (mục 3).
- L154–158 `grammarErrorSchema`: count int ≥0; examples KHÔNG có min/max.
- L84–92 `subCriteriaSchema` = record<string, number 0–9>, optional trên `criteriaScoreSchema` (L120); L94 `bandScoreSchema` 4–9 bước 0.5 (overall); L96 `generatedCriterionBandScoreSchema` integer 4–9 (criterion).
- L339–350 `generatedGradingResponseSchema`: errors[] không min/max; logicAnalysis/sentenceCorrections optional. Không có field nào taskResponse-specific ngoài subCriteria keys (do prompt quyết định).

## 5. Eval harness — `apps/api/src/grading-evals/`
- `grading-eval-metrics.ts`: `taskResponseAbsDelta` (L98, L127), `taskResponseMae` (L173) — metric TR sẵn có; `overallMae` L164, `exactOverallRate` L155, `withinHalfOverallRate` L175, `maxOverallSwing` L159; error-quality metrics: `rewritePresenceRate` L217–240, `crossCriterionDuplicateRate` L247–274, `severityStabilityScore` L282–334 (modal severity per errorType). KHÔNG có metric đếm số lỗi per criterion.
- `score-grading-eval.ts`: CLI scoring thuần (load cases + jsonl → metrics → report), không gate riêng.
- `writing-framework-grading-regression.ts` (regression gate): chỉ gate `overallMae`, `maxOverallSwing`, `exactOverallRate`, `withinHalfOverallRate` (L30–39) — KHÔNG gate `taskResponseMae` per-criterion.
- `writing-framework-metrics.ts`: `computeWritingFrameworkGates` L18; `validateTask2Semantics` L119–156 (distinctMainIdeas, perIdeaSupportComplete, logicGapTypes phải detect đủ expected gaps L142–152, feedbackEvidence); source-facts L164–193; sample surface band ≥7 (L104); rewrite band delta range (L107–115).
- Fixtures: `fixtures/writing-framework-grading-beta-cases.json` — xem báo cáo chính (5 case Task2-only, keys `{id,task,type,question,essay,target}`, target là gold 4 criterion, vd `grading-task2-missing-bridge-001` target TR 5); `fixtures/sample-cases.json` — 4 case (3 task1, 1 task2) + `expectedIssueTags`/`teacherNotes`; `fixtures/writing-framework-cases.json` — 16 case có `expectations`/`surface` (sample/rewrite/grading/injection). Baseline regen: `stamp-writing-framework-baseline.ts`.

## 6. Web UI — `apps/web/src/app/components/`
- Severity badge logic: `grading-error-severity.ts` — `SEVERITY_ORDER` L7, badge class/letter L14–30, `shouldShowSeverityBadge` L65 (hiện badge cho mọi severity có mặt, kể cả low).
- `grading-results-inline-error-items.ts` L15–40: group errors theo criterion (`taskResponse` có tab riêng), sort critical trước — hoàn toàn task-agnostic → badge + tab TR hiển thị cho CẢ Task 1 lẫn Task 2 (miễn model trả severity/errorType).
- `grading-results-inline-errors-section.tsx` L66–94: tab button per criterion với số đếm lỗi (`{count}` L94), disabled khi 0; render khi có items, không gate theo task.
- `essay-annotation-view.tsx` L82–89: soft-parse criterion/severity/errorType (legacy không có → undefined, badge-less); badge trong essay L233–242.
- `GradingResults.tsx`: criteriaTabs + annotated essay không gate theo task (L109–129); `GradingLogicAnalysisSection` fail-closed chỉ task2 (`grading-logic-analysis-section.tsx` L138); paragraphFeedback hidden cho task2 (L204); `GradingSentenceCorrectionsSection` render bảng Task 2, cap 8 do server.

## 7. Rewrite coupling — `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- L188–216 `buildRewriteAlignmentBlock`: prompt rewrite Task 2 PHỤ THUỘC đầu ra grading — forwards N sentenceCorrections "highest-severity" + logicAnalysis chains; yêu cầu rewrite không mâu thuẫn. Snapshot: `grading-rewrite-prompt-builder.task2-prompt-snapshot.json`.
- L256–262 strict rewrite rules; L305 dùng `originalBands.taskResponse`.
- Rủi ro耦合: đổi severity default trong taxonomy / thêm code mới làm đổi (a) ranking corrections được forward, (b) strategic prompt ranking trong grading prompt; Task 1 rewrite không tiêu thụ errors[] trực tiếp qua block này (chỉ Task 2).

## 8. TODO/FIXME strictness debt
- Không có TODO/FIXME/lenient/leniency comment nào trong grading/framework/contracts. Chỉ có prompt text: "STRICT SCORING CALIBRATION" (grading-prompt-builder.ts L45), "APPLY STRICTLY" (L74), "do not inflate" (L496), strict examiner persona (L315).

## Tóm tắt bề mặt thay đổi
- (a) Task 1 TA taxonomy expansion: `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts` (+ test) — prompt tự cập nhật qua `buildTask1ErrorInstruction` (grading-prompt-builder.ts L197–229); enforcement/normalization tự động áp dụng cho code mới (severity fill, criterion derivation).
- (b) Task 2 TR error catching: `apps/api/src/grading/grading-prompt-builder.ts` (`ERROR_QUALITY_RULES` L73–87, `TASK_2_LOGIC_AND_SENTENCE_RULES` L155–177, idea-depth guidance L368–378). Nếu muốn Task 2 bắt buộc errorType/severity: `packages/contracts/src/grading-generated-response-enforcement.ts` (branch task2 hiện no-op với errors[]) + mở rộng gate task1-only tại `grading-response-validation.ts` L174–180 và `grading.service.ts` L256.
- (c) Stricter TA/TR band rules: `grading-prompt-builder.ts` L44–71 (cap L59), L169, L315, L496. KHÔNG tồn tại band clamping server-side nào (`grading-band-scores.ts` thuần trung bình) — strictness band hiện thuần prompt-driven.
- (d) Eval verification: fixtures `writing-framework-grading-baseline-cases.json` + `sample-cases.json` (target bands); `taskResponseMae` đã có trong `grading-eval-metrics.ts`; nếu cần gate regression theo TR: `writing-framework-grading-regression.ts` (hiện chỉ gate overall); baseline regen `stamp-writing-framework-baseline.ts`.

## Câu hỏi chưa giải quyết
1. Task 2 errors[] có nên bắt buộc errorType (mở nhánh enforcement task2 + áp dụng taxonomy) hay giữ optional và chỉ tăng catching qua prompt?
2. Có nên thêm band cap deterministic server-side cho TA/TR (hiện không có cơ chế nào) hay strictness chỉ nằm ở prompt?
3. Gate regression chưa gate `taskResponseMae` — việc thêm có thuộc scope không?
4. Taxonomy mới cho Task 2: tái dùng bảng TASK1 (đang tên task1-) hay tách bảng task2 riêng?
