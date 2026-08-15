---
title: "FE: bỏ chips nhúng + bold hierarchy cho idea chính"
status: todo
priority: P1
effort: 1h
dependencies: []
---

# Phase 2: FE — bỏ chips nhúng + bold hierarchy

## Overview

Panel trái `WritingGuidePanel`: xoá render `CollocationChips` trong `BodySectionView`, nâng visual hierarchy cho topic sentence + idea chính. Panel phải `CollocationSuggestionsPanel` KHÔNG đụng (endpoint độc lập `fetchCollocations`, verified `apps/web/src/app/server-state-query-options.ts:208-221`).

## Requirements

- Functional: body section không còn collocation chips ở cuối; topic sentence + idea row nổi bật hơn explain/example/effect.
- Non-functional: không đổi contracts import nào ngoài bỏ `GuideCollocation`; component không crash với cached data cũ (section có collocations) hoặc mới (không có).

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Không modify: `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx`

## Implementation Steps

1. `BodySectionView` (line ~218-222): xoá block render:
   ```tsx
   {section.collocations.length > 0 && (
     <div className="mt-3">
       <CollocationChips items={section.collocations} />
     </div>
   )}
   ```
2. Xoá `CollocationChips` function (line ~337-356) và import `GuideCollocation` (line 7). Giữ `useCopyToClipboard` hook nếu chỉ CollocationChips dùng → xoá luôn hook + import `Badge`, `toast` nếu không còn reference nào khác trong file (kiểm tra trước khi xoá — fallback renders không dùng Badge/toast).
3. Bold hierarchy:
   - `BodySectionView` line ~205: `<p className="mb-2 font-medium text-foreground">` → `font-semibold`.
   - `IdeaChain` line ~241: row text hiện `text-muted-foreground` chung cho 4 rows — tách: row `Idea` dùng `font-medium text-foreground`, 3 rows còn lại giữ `text-muted-foreground`.
4. Typecheck + test web.

## Todo

- [x] Xoá CollocationChips render + function + dead imports
- [x] topicSentence font-semibold; idea row font-medium text-foreground
- [x] Typecheck + web tests pass

## Success Criteria

- [x] `pnpm --filter` web `typecheck` pass (`tsc --noEmit`)
- [x] `pnpm run test` web subset pass (không có test nào reference CollocationChips trong guide panel)
- [x] Manual/staging check: panel phải vẫn render collocation groups; panel trái body section hết chips; Idea/TopicSentence đậm hơn Explain/Example/Effect

## Risk Assessment

Risk: xoá quá tay import dùng chung (Badge/toast dùng ở fallback paths?) — step 2 yêu cầu grep reference trước khi xoá.
Rollback: revert 1 file FE.
