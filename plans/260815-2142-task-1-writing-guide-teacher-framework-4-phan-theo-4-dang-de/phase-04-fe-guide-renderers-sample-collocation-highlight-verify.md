---
phase: 4
title: "FE: guide renderers + sample collocation highlight + verify"
status: pending
priority: P2
effort: 3h
dependencies: [phase-01, phase-02, phase-03]
---

# Phase 4: FE — guide renderers + sample collocation highlight + verify

## Overview

FE render 3 section kind mới của Task 1 teacher scaffold trong guide panel (giữ generic fallback cho kind lạ), và khi bật "Xem bài mẫu" (readOnly mode) mỗi section render highlighted view THAY Textarea với collocation gợi ý được highlight `<mark>` + tooltip nghĩa. Kết thúc bằng verify toàn workspace + smoke thủ công 1 question task1 (lazy regen cascade).

## Requirements

**Functional**
- `writing-guide-panel.tsx` AIGuide kind-switch thêm 3 branch mới (trước generic fallback):
  - `t1-introduction` → label "Introduction" + `paraphraseHint` (LabeledHint "Paraphrase đề")
  - `t1-overview` → label "Overview" + badge visualType VN + `overviewHint`
  - `t1-body` → `title` ("Body 1"/"Body 2") + `dataGrouping` + `comparisonFocus`
- Badge visualType VN: `no-change` = "Không thay đổi theo thời gian", `changes-over-time` = "Thay đổi theo thời gian", `map` = "Bản đồ", `process` = "Quy trình"
- Generic fallback cho kind lạ GIỮ NGUYÊN (rolling deploy safety)
- Static fallback `Task1Guide` (`:332-363`) giữ nguyên (chỉ dùng khi guide query error)
- Bài mẫu readOnly: mỗi section render paragraphs với `<mark title={`${phrase} — ${meaning}`}>` cho mọi collocation phrase xuất hiện trong content (matcher tự lo case-insensitive + overlap-safe); không có match → text thường; collocation query error → fallback Textarea readOnly như cũ (graceful degradation)
- Toggle "Xem bài mẫu" UX giữ nguyên (snapshot user draft, prefetch, request-id guard — `EssaySubmission.tsx:218-263` không đổi logic)
- **Highlight input filter (red-team F11)**: bỏ collocation phrases <2 từ trước khi truyền vào `createCollocationHighlightSegments` — matcher `indexOf` không word-boundary (`grading-collocation-highlight-segments.ts:40-57`) nên phrase 1 từ như "peak" sẽ match cả "speak"; collocation items KHÔNG enforce 2-5 từ ở schema (chỉ là prompt rule trong `collocation.service.ts`)
- **Stale-cache sync (red-team F8)**: khi essay fetch thành công trong handleSampleToggle flow (`EssaySubmission.tsx:218-263`) → invalidate `queryClient` query `['collocations', questionId]` + writing-guide query — staleTime collocation/guide 30min (`server-state-query-options.ts:208-221`) dài hơn essay 5min; không invalidate sẽ highlight collocation cũ trên essay mới trong suốt 30 phút

**Non-functional**
- Tái dùng highlight infra có sẵn: `createCollocationHighlightSegments` (`grading-collocation-highlight-segments.ts:18-83`) + `<mark>` pattern (`grading-highlighted-rewrite.tsx:29-40`) — KHÔNG viết matcher mới
- Collocation data dùng chung query với panel phải (`['collocations', questionId]`, staleTime 30min — `server-state-query-options.ts:208-221`) → không double-fetch
- `writing-guide-panel.tsx` đã 463 dòng → views mới + primitives tách file riêng (modularization rule >200 dòng)

## Architecture

Data flow guide: `writingGuideQueryOptions` → `res.json()` (không zod-parse) → `AIGuide sections` → kind-switch. Kind mới dispatch sang views file mới; primitives chung (`GuideSection`, `LabeledHint`) extract sang file riêng để tránh circular import (panel ↔ views).

Data flow highlight: `EssaySubmission` — khi `isSampleMode && canFetchSampleEssay(selectedQuestion)` → `useQuery(collocationSuggestionsQueryOptions(id))` với `enabled` throttle theo sample mode → flatten `groups[].items[]` → truyền `highlightCollocations` xuống `StructuredEssayForm` → khi `readOnly && items.length > 0` render `HighlightedSampleSection` thay `<Textarea>`: `createCollocationHighlightSegments(content, items)` → segments → `<mark>` với meaning lookup từ `Map<phrase, meaning>`.

Type widening bắt buộc: `ImprovedEssayCollocation` đòi `phonetic` + `meaningVi` (`grading-contracts.ts:258-266`) còn `CollocationItem` chỉ có `phrase` + `meaning` (`collocation-contracts.ts:3-7`) → param của `createCollocationHighlightSegments` widen thành `ReadonlyArray<{ phrase: string }>` (function chỉ đọc `.phrase` — verified `:33,36`); mọi caller hiện có (ImprovedEssayCollocation[]) vẫn assignable — backwards compatible.

## Related Code Files

- **Modify**: `apps/web/src/app/components/grading-collocation-highlight-segments.ts` (widen param type only)
- **Modify**: `apps/web/test/grading-collocation-highlight-segments.test.ts` (ADD case input phrase-only shape — red-team F14)
- **Create**: `apps/web/src/app/components/essay-submission/writing-guide-section-primitives.tsx` (extract `GuideSection` + `LabeledHint`)
- **Create**: `apps/web/src/app/components/essay-submission/writing-guide-task1-section-views.tsx` (3 views + `TASK1_VISUAL_TYPE_LABELS`)
- **Modify**: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` (import primitives thay bản địa + wire 3 kind)
- **Modify**: `apps/web/src/app/components/essay-submission/structured-essay-form.tsx` (prop `highlightCollocations` + `HighlightedSampleSection`)
- **Modify**: `apps/web/src/app/components/EssaySubmission.tsx` (useQuery collocations khi sample mode + truyền prop)

## Implementation Steps

1. **Widen matcher type** — `grading-collocation-highlight-segments.ts`: đổi signature `collocations: ImprovedEssayCollocation[]` → `collocations: ReadonlyArray<{ phrase: string }>`; bỏ import type ImprovedEssayCollocation nếu không còn dùng. Logic không đổi.
2. **Extract primitives** — tạo `writing-guide-section-primitives.tsx`: move `GuideSection` (`writing-guide-panel.tsx:446-463`) + `LabeledHint` (`:321-330`) sang file mới (export), panel import lại. Render output byte-identical.
3. **Tạo `writing-guide-task1-section-views.tsx`**:
   - `export const TASK1_VISUAL_TYPE_LABELS: Record<Task1VisualType, string> = { 'no-change': 'Không thay đổi theo thời gian', 'changes-over-time': 'Thay đổi theo thời gian', map: 'Bản đồ', process: 'Quy trình' }` (import `Task1VisualType` từ `@writebuddy/contracts`)
   - `Task1IntroductionSectionView({ section, color })`: `<GuideSection title="Introduction">` + `LabeledHint label="Paraphrase đề" text={section.paraphraseHint}` (styling mirror `IntroSectionView` `:178-191`)
   - `Task1OverviewSectionView({ section, color })`: `<GuideSection title="Overview">` + badge visualType (Badge component nhỏ hoặc `<span>` styled — mirror badge pattern `writing-guide-panel.tsx:90-98`) + `LabeledHint label="Định hướng" text={section.overviewHint}`
   - `Task1BodySectionView({ section, color })`: `<GuideSection title={section.title}>` + `LabeledHint label="Gộp dữ liệu" text={section.dataGrouping}` + `LabeledHint label="So sánh" text={section.comparisonFocus}`
   - Props type dùng `Extract<GuideSection, { kind: 't1-introduction' }>` etc. (pattern `:182`)
4. **Wire vào `writing-guide-panel.tsx`** AIGuide (`:150-176`): thêm 3 `if (section.kind === "t1-introduction" | "t1-overview" | "t1-body")` branch trước comment generic fallback (`:171-172`); import views từ file mới. Comment update: fallback vẫn cover unknown/missing kind.
5. **`structured-essay-form.tsx`**:
   - Props thêm `highlightCollocations?: Array<{ phrase: string; meaning: string }>`
   - Component nội bộ `HighlightedSampleSection({ content, collocations })`: build `Map<phrase, meaning>`; `createCollocationHighlightSegments(content, collocations)` → render `<div className="min-h-[100px] whitespace-pre-line rounded-md border bg-muted/30 p-3 text-sm leading-relaxed data-[readonly=true]:opacity-90">` (visual parity với Textarea readOnly hiện có `:68-78`) với segments: highlight → `<mark className="rounded-sm bg-yellow-100 px-0.5 font-medium text-inherit dark:bg-yellow-900/40" title={`${segment.phrase} — ${meaningLookup.get(segment.phrase) ?? ''}`}>` (mark classes copy `grading-highlighted-rewrite.tsx:30-36`); text → `<span>`
   - Render condition: `readOnly && highlightCollocations && highlightCollocations.length > 0` → `HighlightedSampleSection`; ngược lại Textarea như cũ. Word count row giữ nguyên (đọc `section.content` — không đổi)
6. **`EssaySubmission.tsx`**:
   - Import `useQuery` (đã có `useQueryClient`; thêm `useQuery` từ `@tanstack/react-query`) + `collocationSuggestionsQueryOptions`
   - `const collocationsQuery = useQuery({ ...collocationSuggestionsQueryOptions(selectedQuestion?.id), enabled: isSampleMode && canFetchSampleEssay(selectedQuestion) })` — spread giữ queryKey + staleTime; enabled override chỉ fetch khi cần
   - `const highlightItems = (collocationsQuery.data?.groups.flatMap((g) => g.items) ?? []).filter((item) => item.phrase.trim().split(/\s+/).length >= 2)` — **filter phrases ≥2 từ (red-team F11)**: matcher indexOf không word-boundary, phrase 1 từ gây false positive ("peak" trong "speak")
   - Trong flow `handleSampleToggle` (`:218-263`): sau khi essay fetch thành công (sau `await queryClient.fetchQuery(sampleEssayOptions)` hoặc tương đương nơi essay data về) → `queryClient.invalidateQueries({ queryKey: ['collocations', selectedQuestion.id] })` + invalidate writing-guide query key — đồng bộ staleTime 30min của collocation/guide với essay 5min, tránh highlight collocation cũ trên essay mới (red-team F8)
   - Truyền `<StructuredEssayForm ... readOnly={isSampleMode} highlightCollocations={isSampleMode ? highlightItems : undefined} />` (`:394-399`)
7. **Verify**:
   - `pnpm run typecheck`
   - `pnpm --filter @writebuddy/api test` (focus: writing-questions + ielts-writing-framework suites xanh)
   - `pnpm --filter @writebuddy/web test` (`apps/web/package.json:12` — suite matcher hiện 9 tests; widen signature `createCollocationHighlightSegments` cần gate — red-team F14). ADD case trong `apps/web/test/grading-collocation-highlight-segments.test.ts`: input là mảng phrase-only `{ phrase }` (không phonetic/meaningVi) — type widen phải compile + behavior không đổi (giữ 9 tests cũ xanh)
   - `pnpm run build` (hoặc dev smoke: `pnpm run dev` mở http://localhost:9000)
   - Smoke thủ công 1 question task1 published (dev DB): mở trang viết bài → chờ guide regen (15-60s lazy) → kiểm: 4 section kind mới render; badge visualType đúng dạng đề; bật "Xem bài mẫu" → essay regen cascade → highlight `<mark>` hiện với tooltip phrase — meaning (phrase 1 từ KHÔNG bị highlight nhầm trong từ dài hơn); tắt toggle → draft user phục hồi; resize <xl → collocation panel ẩn nhưng highlight vẫn hoạt động

## Success Criteria

- [ ] 3 kind mới render đúng trong guide panel; kind lạ/generic vẫn render fallback không crash
- [ ] Badge visualType 4 nhãn VN đúng mapping
- [ ] Bài mẫu readOnly: section có collocation match → `<mark>` + tooltip `phrase — meaning`; không match → text thường; collocation fetch fail → Textarea readOnly fallback; phrase <2 từ bị lọc trước matcher (không highlight "peak" trong "speak")
- [ ] Essay fetch thành công → invalidate collocations + writing-guide queries (không còn highlight collocation cũ trên essay mới trong cửa sổ 30min)
- [ ] Matcher widen không break caller hiện có (grading results vẫn build + render — typecheck + build gate)
- [ ] Toggle sample mode on/off giữ nguyên behavior snapshot/restore
- [ ] `pnpm run typecheck` + `pnpm --filter @writebuddy/api test` + `pnpm --filter @writebuddy/web test` (9 tests matcher cũ + case phrase-only mới) + `pnpm run build` pass
- [ ] Smoke checklist task1 question pass đủ 5 điểm bước 7

## Risk Assessment

| Risk | L | I | Mitigation |
|------|---|---|---|
| Circular import panel ↔ primitives ↔ views | L | L | Primitives file không import gì từ panel/views — dependency một chiều panel→primitives, views→primitives, panel→views |
| Bài mẫu regen 15-60s sau bump version — user bật "Xem bài mẫu" thấy chờ lâu (isFetchingSample spinner có sẵn) | M | L | UX hiện có đã handle (Loader2 `:372` + staleTime 5min cache); thông báo lỗi toast có sẵn (`:257`) |
| Collocation query fail trên màn <xl (panel chưa fetch bao giờ) → highlight không hiện | L | L | Graceful degradation về Textarea readOnly; smoke bước 7 kiểm case này |
| `mark` tooltip trên mobile không hover được | M | L | Text vẫn highlight (visual); meaning xem được ở collocation panel xl; non-blocking, ghi nhận cho iteration sau |
| FE không có unit test cho views mới (repo không có test infra cho các component này — verified scout §6) | M | M | Gate bằng typecheck + build + smoke checklist 5 điểm; risk chấp nhận theo design scope; matcher (file có suite sẵn) CÓ gate web test — red-team F14 |
| Kind mới đến FE khi API chưa regen xong (doc version mới shape generic — phase 1 risk) | M | L | Generic fallback render an toàn; tự đúng khi regen kế tiếp |

**Known limitation (red-team ghi nhận)**: highlight chỉ khả dụng khi essay generate được — task1 essay hard-require image hợp lệ (`sample-essay-framework.service.ts:140-141` throw "Missing or invalid Task 1 visual"); question có ảnh hỏng/missing vẫn có guide mới (guide gen lenient text-only) nhưng KHÔNG có bài mẫu → không có highlight. FE hiển thị lỗi sample essay hiện có, không phải bug của phase này.

Rollback: revert FE commit — panel về kind-switch cũ (kind mới rơi vào GenericSectionView, gần rỗng nhưng không crash), form về Textarea readOnly. Không state/schema FE nào persist.
