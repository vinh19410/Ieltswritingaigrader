---
title: "Admin questions: tách cột Status khỏi cột Title"
status: completed
created: 2026-08-08
branch: develop
scope: single-file UI change
issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/145
---

# Admin questions — Status thành cột riêng

## Outcome
Bảng quản lý câu hỏi tại `/admin/questions` hiển thị **Status** ở một cột riêng,
không còn nhồi badge status bên dưới tiêu đề trong cột Title.

## Vì sao
Hiện `AdminQuestionsTable` render `<Badge>` status ngay trong ô Title
(`admin-questions-table.tsx:105-110`). Gộp chung khiến khó quét trạng thái theo
cột và khó sắp xếp thị giác. Tách cột giúp bảng rõ ràng, nhất quán với các cột
Task/Type/Updated.

## Constraints
- Chỉ thay đổi trình bày (presentation). Không đổi contract, API, data shape.
- Giữ nguyên `STATUS_BADGE_VARIANT`, biến thể badge và `capitalize`.
- Giữ nguyên hành vi chọn dòng, phân trang, row actions.
- Tuân thủ KISS/DRY, giữ style Tailwind hiện có.

## Non-goals
- Không thêm sắp xếp (sort) theo status.
- Không thêm filter mới (toolbar đã có `statusFilter`).
- Không đụng `admin-questions-list.tsx`, form dialog, hay backend.

## Acceptance criteria
- [ ] Header bảng có cột `Status` tách riêng (đặt ngay sau `Title`).
- [ ] Ô Title chỉ còn tiêu đề; badge status chuyển sang ô `Status`.
- [ ] Badge vẫn dùng đúng variant theo `published`/`draft`/`archived` + `capitalize`.
- [ ] `pnpm --filter web typecheck` và lint pass; UI không lỗi cột lệch.

## Phases
| # | Phase | Status | File |
|---|-------|--------|------|
| 1 | Tách cột Status trong bảng | completed | [phase-01](phase-01-status-column.md) |

## Open questions
- Vị trí cột Status: mặc định đặt **ngay sau Title** (trước Task). Nếu muốn đặt
  cuối trước Actions, báo lại.
