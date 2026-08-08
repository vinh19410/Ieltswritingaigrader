---
title: "Admin Writing Question Management"
description: "Admin CRUD + publish/hide/archive cho writing questions Task 1/Task 2 dưới AdminGuard: controller/service admin riêng, status 3 giá trị (draft/published/archived), bulk publish, soft-delete; kèm P0 fix importer $set đè status."
status: completed
priority: P1
effort: "3-4d"
tags: [feature, admin, writing-questions, nestjs, mongodb, tanstack, contracts]
created: 2026-08-07
branch: "develop"
mode: hard
scope: expansion
blockedBy: []
blocks: []
---

# Admin Writing Question Management

## Overview

Cho phép admin quản lý câu hỏi writing (Task 1/Task 2) từ trang `/admin`: **thêm / sửa / xóa / ẩn / hiện**. Tận dụng hạ tầng admin đã có (`AuthGuard` + `AdminGuard` fail-closed allowlist, `/admin` web shell, shadcn UI kit). Đây là **write path đầu tiên** của admin (mọi endpoint `/admin/*` hiện tại đều read-only GET).

Cơ chế ẩn/hiện/xóa gói gọn trong 1 field `status`:

| Hành vi user | status | Public API thấy? | Admin list mặc định thấy? |
|---|---|---|---|
| Hiện (publish) | `published` | ✅ | ✅ |
| Ẩn (unpublish) | `draft` | ❌ | ✅ |
| Xóa (soft-delete) | `archived` | ❌ | ❌ (có filter để xem lại + restore) |

**Nguồn quyết định thiết kế:** scout backend/frontend + counsel `kongming` (advisory `--advice`) + 2 quyết định product do user chốt.

## Locked decisions

| Quyết định | Chọn | Lý do |
|---|---|---|
| Kiến trúc API | `admin-writing-questions.controller.ts` + `admin-writing-questions.service.ts` **riêng** trong `AdminModule` sẵn có | `AdminController` sắp vượt 200 dòng (CLAUDE.md); giữ `WritingQuestionsService` public read-only là tính chất an toàn |
| Enum status | `draft \| published \| archived` | Gộp cả hide/show và soft-delete vào 1 cơ chế (kongming) |
| Ẩn/hiện | toggle `draft` ↔ `published` | KISS; không thêm status `hidden` riêng (YAGNI — 1 admin, cùng hành vi ẩn) |
| Xóa | **soft-delete** = `status:'archived'` (user chốt) | `grading_results`/`submissions` tham chiếu `questionId`; hard-delete phá lịch sử bài chấm, không khôi phục được |
| Bulk publish | **Có** (select-all → publish/hide) (user chốt) | Toàn bộ kho hiện là `draft`, publish từng câu là cực hình |
| contentHash khi create | compute server-side qua `createWritingQuestionContentHash` sẵn có; E11000 → `ConflictException` 409 | Giữ unique-identity invariant của importer |
| contentHash khi edit content-field | **recompute** hash; E11000 → 409 | Giữ ngữ nghĩa "hash of content" |
| Ảnh Task 1 | **URL text input + `<img>` preview** | Repo KHÔNG có infra lưu ảnh; upload = quyết định hạ tầng riêng ngoài scope |
| Admin quyền | binary admin (allowlist env), không role/audit-log per-edit | Khớp `AdminGate` binary hiện có (YAGNI) |
| Importer status trên re-import | fix sang `$setOnInsert` (giữ publish) | **Bug hiện tại**: `$set` đè `status:'draft'` khi re-import → unpublish mọi câu admin đã publish |

## Invariants không được phá

1. Public API `/writing-questions*` chỉ trả `status:'published'` (`WritingQuestionsService` giữ nguyên, KHÔNG thêm mutation).
2. Public contract `WritingQuestionResponse` KHÔNG expose `status`/timestamps/`contentHash`/`rawPayload`.
3. `contentHash` unique là identity cho importer upsert — admin create/edit phải tôn trọng.
4. Mọi endpoint mutation nằm sau `@UseGuards(AuthGuard, AdminGuard)`.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Fix importer không còn reset `status` khi re-import (điều kiện tiên quyết cho publish) | P1 |
| 2 | Admin contracts cho list/create/update/status/bulk (zod, tách khỏi public) | P1 |
| 3 | Admin API: list toàn status + create + update + set-status + bulk-set-status, dưới AdminGuard | P1 |
| 4 | Trang `/admin/questions`: table + filter(task/status/search) + phân trang + badge status + toggle publish + bulk publish/hide + form thêm/sửa + dialog archive | P1 |
| 5 | Tests (importer, service, guard-wiring, contract public không lộ status) + docs cập nhật | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Fix importer status reset (P0)](./phase-01-start.md) | Pending |
| 2 | [Phase 2: Admin question contracts](./phase-02-admin-question-contracts.md) | Pending |
| 3 | [Phase 3: Admin question API service and controller](./phase-03-admin-question-api-service-and-controller.md) | Pending |
| 4 | [Phase 4: Web admin questions UI](./phase-04-web-admin-questions-ui.md) | Pending |
| 5 | [Phase 5: Docs and verification](./phase-05-docs-and-verification.md) | Pending |

**Thứ tự & phụ thuộc:** Phase 1 độc lập, có thể ship trước. Phase 3 phụ thuộc Phase 2 (contracts). Phase 4 phụ thuộc Phase 2+3. Phase 5 cuối.

## Success Criteria

- [ ] Chạy lại importer KHÔNG reset câu đã `published` về `draft` (integration test chứng minh).
- [ ] Admin đăng nhập (trong allowlist) mở `/admin/questions`, thấy table câu hỏi mọi status.
- [ ] Admin tạo câu Task 1/Task 2 mới (status mặc định `draft`); nội dung trùng câu đã có → báo lỗi 409 rõ ràng.
- [ ] Admin sửa câu hỏi; đổi field nội dung recompute hash; trùng câu khác → 409.
- [ ] Admin publish/ẩn 1 câu (toggle) và nhiều câu cùng lúc (bulk) — public list phản ánh đúng.
- [ ] Admin archive (xóa) 1 câu → biến mất khỏi list mặc định + public; xem qua filter archived và restore về draft được.
- [ ] Non-admin gọi bất kỳ endpoint `/admin/questions*` → 403; chưa đăng nhập → 401.
- [ ] Public `GET /writing-questions` vẫn chỉ trả `published`, response không lộ `status`.
- [ ] `pnpm typecheck`, `pnpm check`, `pnpm test` xanh.

## Open Questions

- ~~Có cần cấm sửa `prompt` của câu đã có submission?~~ **RESOLVED (confidence HIGH): cho sửa tự do.** Grading lưu snapshot đề bài ngay trong payload chấm (`grading.service.ts:79` set `question: essay.question`; grading result persistence lưu field `question` là text đề tại thời điểm chấm). Grading KHÔNG đọc live prompt theo `questionId` khi hiển thị lại kết quả cũ → sửa prompt về sau không làm lệch bài đã chấm. Không cần cấm sửa / versioning.
- ~~Index text cho search?~~ Giữ regex `title` + filter (Phase 3) như plan; nâng cấp sau nếu chậm. Không phải blocker.

<!-- slug: admin-writing-question-management -->
