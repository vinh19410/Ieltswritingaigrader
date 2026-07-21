---
phase: 2
title: "Tracking UI Simplification"
status: pending
priority: P1
dependencies: [1]
effort: "2h"
---

# Phase 2: Tracking UI Simplification

## Overview

Replace the duplicate error pie/list layout with a compact 4-criterion error analysis surface. Keep `Theo tiêu chí` as score progress, not error analysis.

## Context Links

- Phase 1 contract: `./phase-01-contract-and-backend-aggregation.md`
- Current UI: `apps/web/src/app/components/ErrorTracking.tsx`
- Current copy: `apps/web/src/i18n/locales/vi/tracking.json`, `apps/web/src/i18n/locales/en/tracking.json`
- Existing criterion labels/colors: `apps/web/src/app/components/grading-inline-error-criterion-styles.ts`

## Requirements

- Functional: tab `Phân tích lỗi` displays exactly 4 IELTS criteria.
- Functional: remove separate `Phân phối lỗi` and `Danh mục lỗi` sections.
- Functional: each criterion shows count, percentage/progress, trend icon/text, and optional top categories.
- Functional: `Bước tiếp theo` focuses on the highest-count criterion, not a free-form category.
- Functional: `Theo tiêu chí` remains the existing band-score progress chart.
- Non-functional: keep current shadcn-style cards, tabs, badges, Progress, and Recharts conventions.
- Non-functional: text must fit on mobile and desktop.

## Architecture

Transform `data.criterionErrorBreakdown` into display rows:

```ts
const criterionRows = data.criterionErrorBreakdown.map((item) => ({
  label: t(`criteria.${item.criterion}`),
  count: item.count,
  percentage: item.percentage,
  trend: item.trend,
  topCategories: item.topCategories.slice(0, 3),
}));
```

Use one unframed section/card grid instead of nested duplicate cards. A simple 2x2 criterion card grid is preferable to a pie chart because the product goal is comparison and focus, not share-of-whole decoration.

If `ErrorTracking.tsx` grows further, extract only local helpers/components such as:

- `tracking-criterion-error-card.tsx`
- `tracking-trend-indicator.tsx`

Do not extract prematurely if deleting pie chart code makes the component shorter.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ErrorTracking.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/tracking.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/tracking.json`
- Possibly read/reuse: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-inline-error-criterion-styles.ts`
- Optional create if needed: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/tracking-criterion-error-card.tsx`

## Implementation Steps

1. Remove pie chart-only data and imports from `ErrorTracking.tsx` when no longer used (`PieChart`, `Pie`, `Cell`, `COLORS`).
2. Render the error tab from `data.criterionErrorBreakdown`.
3. Show four criterion rows/cards in canonical order:
   - Task Response / Đáp ứng yêu cầu
   - Coherence & Cohesion / Liên kết
   - Lexical Resource / Từ vựng
   - Grammatical Range & Accuracy / Ngữ pháp
4. For each criterion:
   - show count
   - show localized "errors" label
   - show `Progress` using percentage or relative max count
   - show trend icon with accessible text
   - show top categories as small badges/text only when present
5. Update `topError` logic to choose the top criterion by count.
6. Update next-step copy to reference criterion labels instead of free-form category names.
7. Update EN/VI tracking copy:
   - replace `errorDistribution` and `errorCategories` with criterion-error labels
   - make tab distinction clear: errors by criterion vs score by criterion
8. Verify responsive layout manually or through a focused screenshot if dev server is already running during implementation.

## Success Criteria

- [ ] `Phân tích lỗi` shows only 4 criteria.
- [ ] No pie chart or duplicate category list remains in the error tab.
- [ ] `Theo tiêu chí` still renders the existing band progress chart.
- [ ] Highest-error next step references the top criterion.
- [ ] EN/VI copy no longer mentions separate "Error Distribution" and "Error Categories" sections.
- [ ] Unused Recharts imports are removed.

## Risk Assessment

| Risk | Mitigation |
| --- | --- |
| UI becomes too sparse for users with few errors | Keep top categories under each criterion when data exists. |
| Criterion labels duplicated across namespaces | Prefer existing common labels if convenient; otherwise keep tracking-local keys for this page only. |
| Component remains large | Extract a small presentational card only if necessary; avoid unrelated refactor. |
| Color-only meaning | Include labels, counts, and trend text/icons; do not rely on color alone. |

## Accessibility Considerations

- Keep tab semantics from existing `Tabs`.
- Trend icons need adjacent text or aria label.
- Avoid tiny chart labels; cards/lists are easier to scan on mobile.
