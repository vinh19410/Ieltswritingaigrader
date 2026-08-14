---
phase: 2
title: "Web UI before/after strip + i18n"
status: completed
priority: P1
effort: "1.5h"
dependencies: [1]
---

# Phase 2: Web UI before/after strip + i18n

## Overview
Hiển thị `essayQuote` (neo câu gốc) và strip "So sánh trước – sau" (`whatChanged` + `whyClearer`) trong mỗi card logicAnalysis; historical data không có field mới render y như hiện tại.

## Requirements
- Functional: essayQuote hiển thị đầu cột 1 dạng trích dẫn; strip full-width dưới 3 cột hiện whatChanged + whyClearer với 2 nhãn riêng.
- Non-functional: conditional render — strip chỉ hiện khi có ≥1 field; backward-compat data cũ không thêm khoảng trống; responsive mobile stack dọc như 3 cột hiện tại.

## Architecture
Component `LogicAnalysisCard` trong `grading-logic-analysis-section.tsx` — grid 3 cột giữ nguyên, thêm: (a) blockquote essayQuote trong cột Current Logic (trước chain), (b) div full-width `md:col-span-3` dưới grid chứa strip. Type `LogicAnalysisItem` lấy từ `GradingResult` → contracts type tự có field mới sau Phase 1.

## Related Code Files
- Modify: `apps/web/src/app/components/grading-logic-analysis-section.tsx`
- Modify: `apps/web/src/i18n/locales/vi/common.json` (thêm vào `grading.logicAnalysis`)
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/test/grading-logic-analysis-section.test.tsx`

## Implementation Steps
1. **i18n keys** (vi / en):
   - `essayQuoteLabel`: "Câu trong bài" / "From your essay"
   - `comparisonLabel`: "So sánh trước – sau" / "Before – after comparison"
   - `whatChangedLabel`: "Đã thay đổi gì" / "What changed"
   - `whyClearerLabel`: "Vì sao rõ hơn" / "Why it's clearer"
2. **essayQuote render**: trong cột Current Logic, nếu `item.essayQuote` — blockquote nhỏ (border-l + italic + muted) đặt trên `item.currentLogic`, kèm label `essayQuoteLabel` dạng eyebrow.
3. **Comparison strip**: sau grid 3 cột, nếu `item.whatChanged || item.whyClearer`:
   ```tsx
   <div className="border-t border-border p-4 md:col-span-3">
     <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
       {t("grading.logicAnalysis.comparisonLabel")}
     </p>
     {item.whatChanged && (
       <p><span className="font-medium">{t("grading.logicAnalysis.whatChangedLabel")}:</span> {item.whatChanged}</p>
     )}
     {item.whyClearer && (
       <p><span className="font-medium">{t("grading.logicAnalysis.whyClearerLabel")}:</span> {item.whyClearer}</p>
     )}
   </div>
   ```
   (strip là con của CardContent, sibling sau grid — không cần col-span thực tế; giữ styling đồng bộ tokens hiện có, không thêm màu mới.)
4. **Tests** (`grading-logic-analysis-section.test.tsx`):
   - Update i18n fixture với 4 key mới.
   - Case mới: item đủ field mới → markup chứa quote marker, comparison label, whatChanged/whyClearer markers.
   - Case backward-compat: item chỉ 4 field cũ → markup KHÔNG chứa comparisonLabel/essayQuoteLabel, 3 cột + flawType badge vẫn render (dùng `sampleLogic` hiện có).
   - Case mixed: có whatChanged thiếu whyClearer → vẫn render strip 1 dòng.
   - TRƯỚC KHI chạy focused web tests: `pnpm --filter @writebuddy/contracts build` — web test/typecheck scripts KHÔNG chain build contracts như api (`apps/web/package.json:12-13` vs `apps/api/package.json:18`), contracts resolve qua `dist/` (gitignored); build thiếu → TS2339 giả trên field mới. Hoặc dùng root `pnpm test` (turbo `^build`).

## Success Criteria
- [x] Card mới render đủ: quote + 3 cột + strip so sánh
- [x] Item cũ render không strip, không quote, không layout vỡ
- [x] `pnpm --filter @writebuddy/web test` xanh (logic-analysis test + các test khác không regress)

Evidence (2026-08-14):
- Web 144/144 pass (+4 tests) — blockquote + comparison strip render; labels vi/en đã thêm
- Legacy entry (4 field cũ) render không strip — backward-compat case xanh

## Risk Assessment
Strip làm card dài hơn → field ≤35 từ mỗi cái nên chấp nhận được; mobile stack dọc theo pattern `grid-cols-1 md:grid-cols-3` sẵn có. Type mismatch nếu Phase 1 chưa merge → Phase 2 phụ thuộc Phase 1 (dependencies: [1]).
