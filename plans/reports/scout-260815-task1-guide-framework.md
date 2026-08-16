# Scout report: Task 1 guide → 4-part teacher framework theo 4 dạng đề

Date: 2026-08-15. All paths absolute from repo root `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader`.

## 1. Task 1 writing guide HIỆN TẠI

**Contract shape** — `packages/contracts/src/writing-question-contracts.ts`
- Task 1 KHÔNG có section kind riêng; dùng `genericSectionSchema` (fallback path):
  - `:137-142` `genericSectionSchema = { kind: 'generic', title, content, items?: [{label, text}] }`
- `:149-155` `guideSectionSchema = z.discriminatedUnion('kind', [intro, body, conclusion, paraphrasing, generic])` — thêm kind mới là non-breaking cho FE đã ship (FE fallback generic).
- `:59` `GUIDE_SCHEMA_VERSION = '2026-08-14-v2'`
- Comment `:134-136` ghi rõ: "Task 1 guides, static fallback, and any unknown kind render as generic".

**Prompt sinh gì** — `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`
- `:26-30` `isTask2 = question.task === 'task2'` → chọn `buildTask2System` / `buildTask1System`.
- `:91-109` `buildTask1System`: JSON shape `{ "sections": [ { "kind": "generic", "title", "content" (≤15 từ), "items": [{ "label" (≤5 từ), "text" (≤20 từ) }] } ] }`; HARD LIMITS: đúng 4 section generic theo thứ tự: 1. Giải thích đề, 2. Định hướng viết Introduction, 3. Định hướng viết Overview, 4. Phân chia BODY; mỗi section 2-3 items.
- Không có type-aware gì trong task1 prompt (chỉ serialize `question-type` vào user msg `:34`).

**Parser/validator** — `apps/api/src/writing-questions/writing-guide-model-output.ts`
- `:61-63` parity check (intro×1 + body×2 + conclusion×1 + paraphrasing≥1) chỉ áp cho `task === 'task2'`; task1 accept bất kỳ sections nào qua zod `guideSectionSchema`.
- `:42-45` script-leak check; `:76-78` strip collocations cũ trong body.

**FE render** — `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- `:39` `isTask1 = question.task === "task1"`.
- `:101-109` branch: nếu AI guide có data → `<AIGuide sections={guide.sections}/>` (kind-switch, `:150-176`); nếu error → fallback `isTask1 ? <Task1Guide questionType/> : <Task2Guide/>`.
- Tức là: khi AI guide tồn tại, task1 KHÔNG có branch riêng — generic sections render bằng `GenericSectionView` (`:288-319`). Chỉ fallback tĩnh mới branch theo task: `Task1Guide` (`:332-363`, 4 section tĩnh Introduction/Overview/Body1/Body2 + "Loại biểu đồ: {type}") vs `Task2Guide` (`:365-444`, guideByType map theo questionType).
- FE fetch không zod-parse (`res.json()`), defensive cast wide shape (`:156-158`, `:292-299`).

## 2. Task 1 type classification (no-change / changes-over-time / maps / process)

**KHÔNG tồn tại classification "static vs changes-over-time" dưới dạng metadata field.** Chỉ có:

- Question doc field `type: string` (free text): `packages/contracts/src/writing-question-contracts.ts:9` (`writingQuestionResponseSchema`).
- Enum đầy đủ: `packages/contracts/src/grading-contracts.ts:4-11` `essayTypeSchema` = `'bar chart' | 'line graph' | 'pie chart' | 'table' | 'map' | 'process' | 'mixed' | 'unknown' | ...task2 types`; `:14-23` `TASK1_ESSAY_TYPES`, `:26-37` `TASK2_ESSAY_TYPES`.
- **Crawler (metadata, không phải AI)**: `apps/api/src/writing-question-crawler/crawl-youpass.ts:21-29` `TAG_CODE_TO_TYPE = { TABLE: 'table', LINE: 'line graph', BAR: 'bar chart', PIE: 'pie chart', MAP: 'map', PROCESS: 'process', MIXED: 'mixed' }` — extract từ tags YouPass, `:152` `type: config.extractType(item.tags)`.
- **Admin question management**: `packages/contracts/src/admin-writing-questions-contracts.ts:61` create `type: essayTypeSchema`; `:82` update optional; FE dropdown `apps/web/src/app/components/admin-question-form-fields.tsx:29` (`type: essayTypeSchema`). Không có field chartType/taskType/questionType nào khác.

**Static vs time-series → do AI tự nhận lúc grading/generation, KHÔNG phải field**:
- `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:27-42` `buildGenerationRules(task1, type)`: substring match trên type string — `includes('map')` → spatial-changes rule; `includes('process')` → stage-order rule; **else (mọi chart/table/mixed/unknown) → rule bảo model "Classify the visual as single-year or multi-year from the question and image. Use comparison language for static data and trend language only when time-series evidence exists"** (`:38`). Đây là AI-classify tại thời điểm sinh.
- `apps/api/src/grading/grading-prompt-builder.ts:129-137` `TASK_1_FEEDBACK_GUIDANCE`: "Detect the chart's time dimension FIRST... SINGLE time point → COMPARISON language; TWO OR MORE time points → TREND/CHANGE language". Comment `:126-128` giải thích `type` là free-text nên không thể string-gate tin cậy.
- **grading-rewrite-prompt-builder.ts type-aware hints là HARDCODE substring trên type metadata** (không phải AI): `apps/api/src/grading/grading-rewrite-prompt-builder.ts:135-149` `buildTask1CollocationSelectionRule(type)`: `normalizeWritingQuestionType(type).includes('map')` → examples `"was converted into", "relocated"`; `includes('process')` → `"begins with", "undergoes"`; chart fallback (`:148`) → time series `"rose steadily"/"peaked at"` vs static `"accounted for the largest proportion"/"by contrast"/"twice as many"` — model tự chọn theo evidence. `isTask1` tại `:241`.
- Có sẵn enum 5-mode nhưng chỉ trong grading-evals labels: `apps/api/src/grading-evals/grading-eval-contracts.ts:31` `task1Mode: z.enum(['single-year', 'multi-year', 'static', 'map', 'process']).optional()` — dùng cho eval fixtures, không phải production metadata.

→ Kết luận cho plan: 4 dạng đề (no-change, changes-over-time, maps, process) cần classify từ combination của `type` field (map/process dễ) + AI/manual phân biệt static vs time-series (hiện chỉ AI nhận trong prompt; không có chỗ lưu).

## 3. Sample essay

**Prompt task1 anchor vào guide** — `apps/api/src/writing-questions/sample-essay-prompt-builder.ts`
- `:23` `SAMPLE_SECTION_IDS[task1] = ['introduction','overview','body1','body2']` (định nghĩa tại `sample-essay-model-output.ts:9-12`).
- `:24-29` task1 hard limits: ≥160 từ; intro + overview đúng 2 câu; body1/body2 ≥3 câu; không bịa số liệu.
- `:51-56` user msg chứa `teacher-guide-data` (JSON guide sections) + `collocation-list-data` (JSON groups) khi có anchor.
- `:77-81` task1 ANCHORING rule: "follow the teacher guide — its Introduction/Overview/BODY hints decide what the overview summarizes and how body1/body2 split the visual" (hint sections đã tồn tại, khớp với prompt guide task1 hiện tại).
- `:86` CONFIRMED: task1 yêu cầu "weave in at least **4 report collocations** from the provided list verbatim or with natural inflection" (task2 là ≥6, `:85`).

**Validator collocation_usage ≥3 verbatim** — `apps/api/src/writing-questions/sample-essay-framework.service.ts`
- `:24` `MIN_VERBATIM_COLLOCATIONS = 3` (comment `:22-23`: prompt đòi ≥6/≥4 nhưng validate floor 3).
- `:160-163` trong `validate`: `countVerbatimCollocationUsage(result.sections, phrases) < MIN_VERBATIM_COLLOCATIONS` → issue `collocation_usage`.
- Matcher: `sample-essay-model-output.ts:73-84` case-insensitive + collapse whitespace, không match inflected.

**sourceHash** — `apps/api/src/ielts-writing-framework/sample-source-identity.ts:32-43`
- sha256 của `{ task, type (normalized), prompt (normalized), imageUrl, writingGuideDigest, collocationDigest }`. Guide/collocation cache được digest riêng (`:27-30`, absent ≠ present). KHÔNG hash title/sourceUrl/updatedAt (có trong interface `:4-16` nhưng không dùng).
- Hệ quả: guide regenerate (schema bump) → digest đổi → sample essay cũ bị coi stale → regenerate theo `currentEntry` check (`sample-essay-framework.service.ts:214-221`, `sample-essay.service.ts:50-54`).

**IELTS_WRITING_FRAMEWORK_VERSION** — `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:3` = `'2026-08-14-v2'`.

**Lazy generation flow** — `apps/api/src/writing-questions/sample-essay.service.ts:25-48`
`getOrGenerateSampleEssay` → check cache theo version+sourceHash → miss thì `frameworkService.generateOnDemand(questionId, version)`; fail → fallback `question.sampleEssay` pre-framework (`:44`).
`generateEntry` (`sample-essay-framework.service.ts:119-212`) thứ tự:
1. `:124-125` check cache; `:129-132` **generate deps PARALLEL** (`Promise.all([writingGuideService.getOrGenerateGuide, collocationService.getOrGenerateSuggestions])`) — không phải tuần tự, không có thứ tự collocation-trước/sau-guide.
2. `:135` re-read doc để anchors + persisted caches khớp byte với sourceHash sau này.
3. `:140-141` task1 bắt buộc có image hợp lệ (multimodal policy `:238-246`).
4. `:143-144` build anchors + phrases; `:146-184` validated generation loop; `:186-207` persist `sampleEssayFrameworks[version]` với matched-filter guard chống source đổi giữa chừng.

## 4. Collocation suggestions

**Prompt task1** — `apps/api/src/writing-questions/collocation.service.ts:141-152`
- 5-6 groups × 4-6 items; `{"phrase": "English collocation (2-5 từ)", "meaning": "nghĩa tiếng Việt (≤5 từ)"}`; category tiếng Việt. Input chỉ có `${question.prompt}` + `Loại biểu đồ: ${question.type}` — **KHÔNG type-aware** (không nhánh map/process/static; chỉ nhúng type string thô). Task2 branch `:154-163` tương tự ("Dạng đề").
- KHÔNG có validated-repair loop (single call, throw on parse fail `:129-137`); cache không versioned — `doc.collocationSuggestions = {groups, generatedAt}` (`:17-20`, `:71-75`), serve nếu parse được (`:58-67`).

**Response shape** — `packages/contracts/src/collocation-contracts.ts:9-20`
`{ questionId, groups: [{category, items: [{phrase, meaning}]}], generatedAt }` — flat phrases list per category, không phonetic, không alignment data.

**FE panel** — `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx`
- `:98-120` useQuery `collocationSuggestionsQueryOptions`; fallback static TASK1_FALLBACK (`:60-96`, 5 groups: Mô tả xu hướng / So sánh / Nổi bật / Số liệu / Liên kết câu) vs TASK2_FALLBACK (`:22-58`).
- `:143-171` render: category label + Badge chips (phrase + meaning), click copy-to-clipboard.
- Query options: `apps/web/src/app/server-state-query-options.ts:208-221` — enabled khi questionId thật (không custom/fallback-), `retry: false`, `staleTime: 30min`.
- API: `GET /writing-questions/:id/collocations` (`writing-questions.controller.ts:70-82`; FE `api-client.ts:563`).

## 5. FE sample essay render + highlight infrastructure

**Render bài mẫu: KHÔNG có component display riêng** — bài mẫu đổ vào chính form viết bài (read-only):
- `apps/web/src/app/components/EssaySubmission.tsx:69-78` `fillSampleSections(taskType, sampleSections)` map content theo section id vào `getDefaultSections(taskType)`.
- `:218-260` `handleSampleToggle`: prefetch (`:148`), fetch query, `handleSectionsChange(fillSampleSections(...))`; `:398` textarea `readOnly={isSampleMode}`.
- `apps/web/src/app/components/essay-submission/structured-essay-form.tsx:22-33` section ids task1 = `introduction/overview/body1/body2` (label English); `:71-76` mỗi section là 1 `<Textarea>` — **plain text, không structure/annotation/highlight**.

**Highlight infrastructure có sẵn (từ grading results)**:
- `apps/web/src/app/components/grading-collocation-highlight-segments.ts:18-83` `createCollocationHighlightSegments(text, collocations)` → segments `{kind:'text'|'highlight'}`; case-insensitive, longest-match-wins, overlap-safe. Input type `ImprovedEssayCollocation[]` nhưng chỉ dùng field `phrase` → tương thích `CollocationItem` của collocation panel (phrase+meaning).
- `apps/web/src/app/components/grading-highlighted-rewrite.tsx:7-47` `HighlightedRewrite`: split 4 paragraphs (`splitImprovedEssayParagraphs`, `packages/contracts/src/improved-essay-paragraph-structure.ts:19-28`) → `<mark>` vàng + `title={phrase}` per segment.
- `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` dùng HighlightedRewrite trong grading results.
- Annotation overlay khác: `apps/web/src/app/components/essay-annotation-view.tsx:62+` `createEssayAnnotationModel(content, GrammarError[])` — Popover lỗi ngữ pháp trên text (dựa `findEssayQuoteMatches` contracts).
→ Muốn highlight collocation trong bài mẫu ở FE: có thể tái dùng `createCollocationHighlightSegments` + pattern `<mark>` từ `HighlightedRewrite`, nhưng chỗ render phải là surface mới (hiện bài mẫu nằm trong Textarea read-only — không mark được trong textarea).

## 6. Tests

**API — writing-guide / sample-essay** (trong `apps/api/src/writing-questions/`, số `it(`/`test(`):
- `writing-guide.service.test.ts` — 12 tests
- `writing-guide-prompt-builder.test.ts` — 15 tests
- `writing-guide-model-output.test.ts` — 14 tests
- `writing-guide-script-check.test.ts` — 6 tests
- `sample-essay.service.test.ts` — 6 tests
- `sample-essay-framework.service.test.ts` — 7 tests
- `sample-essay-prompt-builder.test.ts` — 4 tests
- `writing-questions.service.test.ts` — tồn tại (controller/service list)

**Collocation: KHÔNG có test file riêng** cho `collocation.service.ts` (không tìm thấy `collocation.service.test.ts` ở API; chỉ có `packages/contracts/test/improved-essay-collocation-alignment.test.ts` cho grading-side alignment).

**Contracts**: `packages/contracts/test/writing-question-contracts.test.ts` — 13 tests; `improved-essay-collocation-alignment.test.ts`.

**Framework**: `apps/api/src/ielts-writing-framework/` — `ielts-writing-framework.test.ts`, `ielts-writing-structure-validator.test.ts`, `sample-source-identity.test.ts`, `validated-writing-generation.test.ts`, `multimodal-source-policy.test.ts`, `task1-error-taxonomy.test.ts`.

**FE tests**: chỉ `essay-annotation-view.test.ts`, `grading-error-severity.test.ts`, `full-test-overall-band.test.ts`, `full-test-result-display.test.ts`, `admin-question-image-upload.test.ts`. KHÔNG có test cho `writing-guide-panel.tsx`, `collocation-suggestions-panel.tsx`, `EssaySubmission.tsx`, hay `grading-collocation-highlight-segments.ts`.

## 7. GUIDE_SCHEMA_VERSION cơ chế bump → regenerate

- Khai báo + contract doc: `packages/contracts/src/writing-question-contracts.ts:53-59` — "Bumped whenever the guide JSON shape or prompt changes; cached docs whose writingGuide.version differs ... are regenerated lazily ... Bumping is the single source of truth for cache stale".
- Read gate: `apps/api/src/writing-questions/writing-guide.service.ts:100-107` — chỉ serve cached khi `doc.writingGuide.version === GUIDE_SCHEMA_VERSION`; mismatch → `generateAndPersistGuide` lazy (in-flight dedupe `:238-251`).
- Persist: `:316-323` `$set: { writingGuide: { sections, generatedAt, version: GUIDE_SCHEMA_VERSION } }`.
- Prewarm sweep theo version: `:125-142` (`prewarmQuestion` idempotent theo version) và `:160-229` (`prewarmGuides`, filter task1/task2, batch). CLI: `apps/api/src/commands/prewarm-writing-guide.command.ts` (docstring `:26-28`: no activate/rollback — mismatch tự regenerate).
- Downstream invalidation: guide regenerate làm `writingGuideDigest` trong sourceHash đổi → sample essay cache stale tự động (`sample-source-identity.ts:39`, check `sample-essay-framework.service.ts:214-221`). Collocation cache KHÔNG versioned (không tự invalidate).

## 8. Task 2 scaffold structure JSON output (để mirror cho task1)

**Prompt JSON shape** — `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:46-89` (`buildTask2System`):
```
{ "sections": [
  { "kind": "intro", "paraphraseHint": "<=25 words VN", "thesisHint": "<=25 words VN" },
  { "kind": "body", "title": "Body 1", "topicSentence": "<=20 words VN",
    "ideas": [ { "idea": "<=20w", "explain": "<=25w", "example": "<=25w", "effect": "<=20w" } ] },
  { "kind": "body", "title": "Body 2", "...same..." },
  { "kind": "conclusion", "summary": "<=25 words VN", "restate": "<=20 words VN" },
  { "kind": "paraphrasing", "chains": [["...","...","..."]] } ] }
```
HARD LIMITS `:81-86`: đúng 5 sections thứ tự intro/body/body/conclusion/paraphrasing; body 1-2 ideas + optional `connector: 'and'|'or'`; paraphrasing 1-4 chains × 2-4 steps English. Rubric inject `buildGenerationRules('task2','')` `:52`. Token budget `MAX_COMPLETION_TOKENS = 12000` (`writing-guide.service.ts:28`).

**Contract mirrors** — `packages/contracts/src/writing-question-contracts.ts`:
- `introSectionSchema :79-83` {kind:'intro', paraphraseHint, thesisHint}
- `bodyIdeaSchema :91-97` {idea, explain, example, effect}
- `bodySectionSchema :104-111` {kind:'body', title, topicSentence, ideas min1 max2, connector?, collocations legacy default []}
- `conclusionSectionSchema :116-120` {kind:'conclusion', summary, restate}
- `paraphrasingSectionSchema :127-130` {kind:'paraphrasing', chains min1 each min2}
- Repair codes: `writing-guide-prompt-builder.ts:123-140` (`truncated`, `non_vi_script`, `invalid_json`, `missing_sections`, `too_many_ideas`, `structure`).

## Ghi chú thêm cho plan

- Sample-essay prompt task1 đã anchor theo "Introduction/Overview/BODY hints" (`sample-essay-prompt-builder.ts:79`) — nếu guide task1 đổi sang 4 phần có kind mới (Introduction/Overview/Body1/Body2), anchor text này cần sync nhưng shape anchor chỉ serialize thẳng `anchors.guide.sections` (`:52`) nên tự theo.
- `writingGuide` cached trong doc có thể là generic cũ trong rollout skew — FE đã defensive (generic renderer fallback), nhưng validator `hasTask2Framework` chỉ gate task2; nếu thêm parity check cho task1 kind mới cần bump GUIDE_SCHEMA_VERSION + mirror repair code `missing_sections` wording (`writing-guide-prompt-builder.ts:132`).
- Collocation prompt task1 cần type-aware thì sửa `collocation.service.ts:141-152` (hiện chỉ nhúng type string); lưu ý collocation cache không versioned — muốn regenerate phải thêm version field hoặc xoá cache.
- FE fetch không zod parse (writing-guide-panel `:156-158`) — kind mới an toàn nhờ generic fallback, nhưng nên parse nhẹ khi thêm renderer mới.

## Unresolved questions

- "4 dạng đề" mapping: no-change chart + changes-over-time không phân biệt được bằng metadata hiện có (chỉ AI-classify trong prompt) — plan phải quyết định: AI-classify lúc generate guide (như `buildGenerationRules` `:38`) hay thêm metadata field (admin form + crawler)?
- Highlight collocation trong bài mẫu: bài mẫu hiện render trong Textarea read-only của form viết bài — cần surface hiển thị riêng (dialog/panel) hay thay Textarea bằng rendered view khi sample mode?
