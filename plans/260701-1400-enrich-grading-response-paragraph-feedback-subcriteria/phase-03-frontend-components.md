---
phase: 3
title: "Frontend components"
status: completed
priority: P2
effort: "4h"
dependencies: [1]
---

# Phase 3: Frontend Components

## Overview

Add two new UI sections to `apps/web/src/app/components/GradingResults.tsx`:
1. **Sub-criteria grid** — shown beneath the band score inside each criterion card
2. **Paragraph Feedback section** — collapsible list of per-paragraph entries with blockquote, Vietnamese comment, and English rewrite

Both sections render only when the respective optional fields are present in the grading result (graceful degradation for existing stored results).

## Related Code Files

- Read: `apps/web/src/app/components/GradingResults.tsx` (understand existing card structure)
- Modify: `apps/web/src/app/components/GradingResults.tsx` (or extract sub-components)
- Create (if needed): `apps/web/src/app/components/grading-sub-criteria-grid.tsx`
- Create (if needed): `apps/web/src/app/components/grading-paragraph-feedback-section.tsx`

## Implementation Steps

1. Read `GradingResults.tsx` in full to understand the existing card structure, imports, and styling conventions.

2. **Always create separate component files** — do not add inline to `GradingResults.tsx`. Create:
   - `apps/web/src/app/components/grading-sub-criteria-grid.tsx`
   - `apps/web/src/app/components/grading-paragraph-feedback-section.tsx`
   
   Import both into `GradingResults.tsx`. (Decision confirmed in validation: GradingResults.tsx is already 96 lines and will exceed 200 with additions — splitting immediately is the right call.)

<!-- Updated: Validation Session 1 - Always create separate component files, not conditional on line count -->

3. **Sub-criteria grid** — inside each criterion card, after the band score row:
   - Render only when `criterionScore.subCriteria` is present and non-empty
   - Display as a small 2-column grid: sub-criterion label (formatted from camelCase to title case) + numeric score
   - Score ≥ 8: green; 6–7.5: amber; ≤ 5.5: red (match existing band color conventions)

4. **Paragraph Feedback section** — a new top-level section after the criteria cards:
   - Render only when `gradingResult.paragraphFeedback` is present and non-empty
   - Section heading (Vietnamese): "Phân tích từng đoạn văn"
   - Each entry is a collapsible card (collapsed by default):
     - **Header:** paragraph label ("Giới thiệu" / "Tổng quan" / "Thân bài 1" / "Thân bài 2" / "Kết luận")
     - **Expanded body:**
       - `quote` — displayed as a styled blockquote (original student text)
       - `comment` — Vietnamese text below the quote
       - `rewrite` — separated visually, labelled "Gợi ý viết lại", English text in a slightly different style

5. Add Vietnamese label mapping for paragraph names:
```ts
const PARAGRAPH_LABELS: Record<string, string> = {
  introduction: 'Giới thiệu',
  overview: 'Tổng quan',
  body1: 'Thân bài 1',
  body2: 'Thân bài 2',
  conclusion: 'Kết luận',
}
```

6. Run `pnpm typecheck` to confirm no TS errors. Do a visual check in the running dev server with a grading result that has the new fields (can use mock data for the check).

## Success Criteria

- [x] Sub-criteria grid appears under band score when `subCriteria` is present
- [x] Sub-criteria grid is absent (no empty container) when field is missing
- [x] Paragraph feedback section appears at bottom of results when `paragraphFeedback` is present
- [x] Each paragraph entry collapses/expands independently
- [x] Paragraph quote is visually distinct (blockquote style)
- [x] Rewrite suggestion is visually distinct from the comment
- [x] Existing results without new fields render without errors or layout shifts
- [x] `pnpm typecheck` passes

## Risk Assessment

- **File size:** `GradingResults.tsx` may already be large — modularize as needed per the 200-line rule.
- **Styling consistency:** Follow existing Tailwind/shadcn patterns already in the file. Do not introduce new UI libraries.
