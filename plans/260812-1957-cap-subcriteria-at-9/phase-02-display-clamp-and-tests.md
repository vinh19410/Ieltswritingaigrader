---
phase: 2
title: "Display safety net + Tests"
status: completed
priority: P2
effort: "45m"
dependencies: [1]
---

# Phase 2: Display safety net + Tests

## Overview

Clamp giá trị hiển thị ≤ 9.0 ở UI (defense-in-depth cho record cũ bypass schema hoặc future regression). Bổ sung test cho schema + component.

## Requirements

- `GradingSubCriteriaGrid` không bao giờ render giá trị > 9.0.
- Test unit chứng minh clamp hoạt động ở cả schema và display.
- Test badge color (score = 9 vẫn dùng badge xanh "≥ 8").

## Related Code Files

Modify:
- `apps/web/src/app/components/grading-sub-criteria-grid.tsx`

Create/Extend tests:
- `packages/contracts/src/grading-contracts.test.ts` (thêm case nếu file đã tồn tại; nếu không, tạo mới với case tối thiểu)
- `apps/web/test/grading-sub-criteria-grid.test.tsx` (mới)

## Implementation Steps

### 1. `apps/web/src/app/components/grading-sub-criteria-grid.tsx`

Thêm helper clamp và dùng ở nơi hiển thị:

```ts
const MAX_IELTS_BAND = 9;

function clampToBand(score: number): number {
  if (Number.isNaN(score)) return 0;
  if (score > MAX_IELTS_BAND) return MAX_IELTS_BAND;
  if (score < 0) return 0;
  return score;
}
```

Trong map render, đổi:

```tsx
{score.toFixed(1)}
```

Thành:

```tsx
{clampToBand(score).toFixed(1)}
```

Đồng thời truyền giá trị đã clamp vào `getScoreBadgeClassName`:

```tsx
const displayScore = clampToBand(score);
// ...
className={cn(
  "shrink-0 rounded-md border px-2 py-0.5 text-sm font-bold tabular-nums",
  getScoreBadgeClassName(displayScore),
)}
// ...
{displayScore.toFixed(1)}
```

### 2. Schema tests — `packages/contracts/src/grading-contracts.test.ts`

Kiểm tra:
- `subCriteriaSchema.parse({ wordCount: 10 })` → `{ wordCount: 9 }`
- `subCriteriaSchema.parse({ wordCount: 9 })` → `{ wordCount: 9 }`
- `subCriteriaSchema.parse({ wordCount: 8.5 })` → `{ wordCount: 8.5 }`
- `subCriteriaSchema.parse({ wordCount: -1 })` throw
- `criteriaScoreSchema.parse(fixtureVoiHistoricalSubCriteria10)` không throw, subCriteria.wordCount = 9

### 3. Component tests — `apps/web/test/grading-sub-criteria-grid.test.tsx`

Render `<GradingSubCriteriaGrid subCriteria={{ wordCount: 10, relevanceToPrompt: 9, positionClarity: 7 }} />`:
- Kỳ vọng: DOM chứa text "9.0" cho `wordCount` (không phải "10.0").
- `relevanceToPrompt` = "9.0", `positionClarity` = "7.0".
- Badge của wordCount có class chứa "green" (vì clamped = 9 ≥ 8).
- `subCriteria` rỗng / undefined → component không render (`return null`).

## Success Criteria

- [ ] Grep `10.0` trong output test không xuất hiện cho subCriteria case.
- [ ] Tất cả test mới pass.
- [ ] Manual: bật dev, mở lại URL shared bài user báo — Word Count hiển thị 9.0, badge xanh.
- [ ] Không regression display cho subCriteria có giá trị hợp lệ (7.0, 8.0, 9.0).

## Risk Assessment

- **Clamp làm mờ tín hiệu debug**: nếu LLM output 10 do bug prompt, UI vẫn hiện 9 làm khó phát hiện. Mitigation (out of scope): thêm structured log ở API khi parse gặp value > 9. Assumption cần alert: phase 1 test schema đỏ nếu prompt fix chưa lan tới sample fixture — signal đủ để phát hiện.
- **Ảnh hưởng snapshot test khác**: nếu có snapshot cho grid hiện tại pass với "10.0" (không có, đã grep), sẽ cần update. Signal: `pnpm --filter web test` báo snapshot mismatch. Response: rebase snapshot sau khi verify là clamp mong muốn.
