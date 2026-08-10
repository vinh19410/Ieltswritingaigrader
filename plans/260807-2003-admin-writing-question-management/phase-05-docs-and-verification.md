---
title: "Phase 5: Docs and verification"
status: todo
priority: P1
---

# Phase 5: Docs and verification

## Overview

Cập nhật docs cho hành vi mới + verify end-to-end toàn bộ tính năng và các invariant. Chỉ chạm docs bị ảnh hưởng (public contract, admin surface, importer status).

## Related Code Files

- Modify: `docs/codebase-summary.md` — thêm admin question management surface (`/admin/questions`, admin-writing-questions controller/service).
- Modify: `docs/system-architecture.md` (nếu có mô tả question lifecycle) — thêm lifecycle draft→published→archived + admin write path.
- Modify: `README.md` — mục "Writing Question Importer": bổ sung note importer giờ giữ `status` khi re-import (không còn reset published); publish/quản lý qua admin `/admin/questions`.
- Không tạo doc mới nếu chỉ cần cập nhật doc sẵn có.

## Requirements

- [ ] Docs phản ánh: status enum 3 giá trị, publish/hide/archive qua admin, importer chỉ tạo draft và không đè status khi re-import.
- [ ] Verify các Success Criteria toàn plan (plan.md).

## Implementation Steps

1. Cập nhật `codebase-summary.md` + `README.md` (+ `system-architecture.md` nếu liên quan).
2. Verify build/test toàn workspace:
   - `pnpm run typecheck`
   - `pnpm run check`
   - `pnpm test`
   - `pnpm --filter @writebuddy/api test:writing-questions-importer`
3. Verify thủ công (local, cần Mongo + admin user id trong `ADMIN_USER_IDS`):
   - login admin → `/admin/questions` → create/edit/publish/bulk/archive/restore.
   - non-admin → 403.
   - public `/writing-questions` chỉ trả published, response không có `status`.
4. Kiểm tra Open Question về sửa `prompt` câu đã có submission: xem `grading_results` có snapshot đề bài không; ghi kết luận vào plan.md (giữ cho-sửa hoặc chuyển sang cấm-sửa-prompt-khi-có-submission).

## Todo

- [ ] Cập nhật docs bị ảnh hưởng
- [ ] Chạy typecheck/check/test/importer-test xanh
- [ ] Verify thủ công các luồng admin + guard + public invariant
- [ ] Kết luận Open Question prompt-editing

## Success Criteria

- [ ] Toàn bộ Success Criteria ở plan.md đạt.
- [ ] Docs không mâu thuẫn với code sau khi ship.
- [ ] CI xanh (typecheck/check/test).

## Risk Assessment

- **Risk:** verify thủ công cần Mongo + config admin — nếu môi trường local thiếu, ít nhất chạy unit/integration test tự động (Phase 1/3) và guard test làm bằng chứng thay thế.
