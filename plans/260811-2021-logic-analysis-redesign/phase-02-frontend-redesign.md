---
phase: 2
title: "Frontend redesign — 3-cột layout"
status: completed
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: Frontend redesign — 3-cột layout

## Overview

Redesign `grading-logic-analysis-section.tsx` theo Stitch layout: mỗi item là 1 card full-width với 3 cột ngang (Current Logic | Problem | Recommended Logic), badge số thứ tự góc trên-trái, arrow connector giữa cột. Giữ shadcn/ui design tokens hiện tại (không dùng Stitch dark palette).

## Requirements

- Functional: 3-cột grid trên desktop (md+), stack dọc trên mobile. Badge số thứ tự. Optional flawType tag trên cột Problem. Arrow icon giữa cột (desktop only).
- Non-functional: Responsive. Accessible (semantic order: current → problem → recommended). Reduced-motion safe (không animation).
- Constraint: Chỉ đổi `grading-logic-analysis-section.tsx` + i18n. Không đụng `GradingResults.tsx` container.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ ①                                                           │
│ ┌──────────────┐ → ┌──────────────┐ → ┌──────────────┐      │
│ │ Current Logic│   │ Vấn đề        │   │ Lập luận nên  │      │
│ │ (keyword     │   │ [flawType tag]│   │ viết          │      │
│ │  chain)      │   │ (problem desc)│   │ (keyword      │      │
│ │              │   │               │   │  chain)       │      │
│ └──────────────┘   └──────────────┘   └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

Mobile: 3 cột stack dọc trong cùng 1 card, arrow xoay xuống (hoặc ẩn).

## Related Code Files

- Modify: `apps/web/src/app/components/grading-logic-analysis-section.tsx` (toàn bộ — rewrite)
- Modify: `apps/web/src/i18n/locales/vi/common.json:241-246` (logicAnalysis block)
- Modify: `apps/web/src/i18n/locales/en/common.json:241-246` (logicAnalysis block)
- Reference (read-only): `stitch-exports/logic-analysis-redesign/design.html` (layout only)

## Implementation Steps

1. **i18n labels** (cả vi + en `common.json`):
   - Thêm `"currentLogicHint": "(Current Logic)"`, `"problemHint": "(Logical Flaw)"`, `"recommendedHint": "(Recommended Path)"` — sub-label nhỏ giống Stitch.
   - Giữ title, currentLabel, problemLabel, recommendedLabel hiện tại.

2. **Component rewrite** (`grading-logic-analysis-section.tsx`):
   - **Container:** `<section className="space-y-4">` — xóa `lg:col-span-2` (code hygiene; GradingResults.tsx:182 dùng flex-col nên col-span inert anyway). Grid parent trong GradingResults không đụng.
   - **Title:** `<CardTitle className="text-lg">` — giữ.
   - **Card layout:** Mỗi item là 1 `<Card>` với `relative overflow-visible` (để badge không bị clip). Trong Card:
     - **Badge:** `<div>` absolute `-top-3 -left-3`,圆形 `w-8 h-8 rounded-full bg-primary text-primary-foreground border-4 border-background`, số thứ tự. Dùng `bg-primary` (token `#030213`) thay vì Stitch `bg-secondary` ( Stitch palette khác).
     - **3-col grid:** `<div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">`. Dùng `divide` thay vì border tay — gọn hơn, consistent.
     - **Column 1 (Current):** Label "Lập luận hiện tại" + hint "(Current Logic)". Body: `item.currentLogic`.
     - **Column 2 (Problem):** Label "Vấn đề" + hint "(Logical Flaw)", màu `text-destructive`. Optional `flawType` tag: `<Badge variant="destructive" className="mb-2">{item.flawType}</Badge>` — chỉ render khi `item.flawType` truthy. Body: `item.problem`.
     - **Column 3 (Recommended):** Label "Lập luận nên viết" + hint "(Recommended Path)", màu `text-primary`. Body: `item.recommendedLogic`.
     - **Arrow connector (desktop):** giữa cột 1→2 và 2→3, icon `ArrowRight` từ lucide-react, positioned absolute ở ranh grid. HOẶC đơn giản hơn: skip arrow, dùng `divide-x` đã tạo visual separation. **Quyết định:** dùng arrow để match Stitch intent, nhưng implementation đơn giản: đặt `<ArrowRight className="hidden md:block absolute ...">` giữa các cột. Nếu phức tạp quá, fallback divide-only.
   - **Empty guard:** `if (!logicAnalysis || logicAnalysis.length === 0) return null;` — giữ.

3. **Type cập nhật:**
   - `LogicAnalysisItem` đã derive từ `GradingResult["logicAnalysis"]` → tự có `flawType?` sau Phase 1. Không cần sửa type tay.

## Success Criteria

- [x] 3-cột layout render đúng trên desktop (md+), stack trên mobile
- [x] Badge số thứ tự hiển thị đúng vị trí góc trên-trái
- [x] flawType tag hiển thị (khi có) trên cột Problem, ẩn khi undefined
- [x] Arrow connector giữa cột (desktop) — hoặc divide line rõ ràng nếu fallback
- [x] Component pass `pnpm run typecheck`
- [x] Visual check: render với mock data có/không flawType

## Risk Assessment

- **Risk:** Arrow absolute-positioning break trên responsive. **Mitigation:** Arrow `hidden md:block` — chỉ desktop. Mobile dùng divide-y (stack dọc, line phân cách ngang). Pre-decided: nếu arrow implementation >30 phút, fallback divide-only (Stitch intent là "flow direction", divide line cũng đạt).
- **Risk:** `lg:col-span-2` trong flex-col container của GradingResults vô hiệu. **Mitigation:** xóa prop (code hygiene, không scope breach — grid parent không đụng).
- **Risk:** Stitch design dùng dark palette/tertiary tokens không có trong project. **Mitigation:** map sang project tokens: Stitch `bg-error-container/20` → `bg-destructive/5`; Stitch `text-error` → `text-destructive`; Stitch `bg-surface-container-low` → default card bg. Verified `docs/design-guidelines.md` dùng shadcn tokens.
