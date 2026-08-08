---
phase: 1
title: "Tách cột Status trong bảng admin questions"
status: completed
priority: P2
effort: "20m"
dependencies: []
---

# Phase 1: Tách cột Status

## Overview
Chuyển badge status ra khỏi ô Title, thêm cột `Status` riêng trong
`AdminQuestionsTable`.

## Requirements
- Functional: bảng có cột Status độc lập; ô Title chỉ hiển thị tiêu đề.
- Non-functional: không đổi contract/API; giữ style hiện có; không lệch cột.

## Architecture
Chỉ chỉnh presentation của một component. Header thêm một `<TableHead>Status</TableHead>`;
body tách `<Badge>` từ ô Title sang một `<TableCell>` mới cùng vị trí.

## Related Code Files
- Modify: `apps/web/src/app/components/admin-questions-table.tsx`

## Implementation Steps
1. Trong `<TableHeader>` (khoảng dòng 89): thêm `<TableHead>Status</TableHead>`
   ngay sau `<TableHead>Title</TableHead>`.
2. Trong `<TableBody>`: ô Title (dòng 105-110) bỏ `<Badge>`, chỉ giữ
   `<div className="font-medium">{question.title}</div>`.
3. Thêm ô mới ngay sau ô Title:
   ```tsx
   <TableCell>
     <Badge variant={STATUS_BADGE_VARIANT[question.status]} className="capitalize">
       {question.status}
     </Badge>
   </TableCell>
   ```
   (bỏ `mt-1` vì badge không còn nằm dưới title).

## Success Criteria
- [ ] Header có cột Status sau Title.
- [ ] Title cell chỉ còn tiêu đề; Status badge ở cột riêng, đúng variant + capitalize.
- [ ] Số cột header khớp số ô mỗi dòng (6 → 7 cột).
- [ ] `pnpm --filter web typecheck` + lint pass.

## Risk Assessment
- Rủi ro: lệch số cột giữa header và body → bảng vỡ layout.
  - Signal: cột Actions lệch, hoặc cảnh báo hydration.
  - Response: đếm lại header vs body cell trước khi commit; verify trực quan.
- Rủi ro rất thấp vì thay đổi cục bộ, không chạm logic.
