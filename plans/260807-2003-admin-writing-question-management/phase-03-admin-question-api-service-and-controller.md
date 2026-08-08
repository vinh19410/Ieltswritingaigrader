---
title: "Phase 3: Admin question API service and controller"
status: todo
priority: P1
---

# Phase 3: Admin question API service and controller

## Overview

Xây API admin cho writing questions: service mutation riêng + controller `/admin/questions` dưới `AuthGuard + AdminGuard`. **Không** thêm mutation vào `WritingQuestionsService` public (giữ read-only + filter `published`). Phụ thuộc Phase 2 (contracts).

## Related Code Files

- Create: `apps/api/src/admin/admin-writing-questions.service.ts`
- Create: `apps/api/src/admin/admin-writing-questions.controller.ts`
- Modify: `apps/api/src/admin/admin.module.ts` — thêm controller vào `controllers`, service vào `providers`.
- Modify: `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts` — thêm index `{ status: 1, createdAt: -1 }` cho admin list sort (idempotent createIndex).
- Reuse: `apps/api/src/writing-question-importer/create-writing-question-content-hash.ts` (`createWritingQuestionContentHash`) cho create/update.
- Reference pattern: `apps/api/src/admin/admin.controller.ts` (zod safeParse → BadRequestException), `apps/api/src/admin/admin-users.service.ts` (Mongo qua `@Inject(MONGO_DB)`), collection name `'writing_questions'`.
- Create (tests): `admin-writing-questions.service.test.ts`; mở rộng `apps/api/src/auth/admin.guard.test.ts` hoặc thêm controller guard-wiring test theo mẫu admin hiện có.

## Endpoints (`@Controller('admin/questions')` + `@UseGuards(AuthGuard, AdminGuard)`)

| Method | Path | Body/Query | Hành vi |
|---|---|---|---|
| GET | `/admin/questions` | query `adminWritingQuestionsListQuerySchema` | list phân trang, mặc định exclude `archived` (trừ khi `status=archived`); filter task/type/status/search(title regex) |
| POST | `/admin/questions` | `adminWritingQuestionCreateSchema` | tạo mới `status:'draft'`, `sourceName:'admin'`, compute `contentHash`; E11000 → 409 |
| PATCH | `/admin/questions/:id` | `adminWritingQuestionUpdateSchema` | cập nhật field nội dung; nếu đụng field trong hash-input → recompute `contentHash`; E11000 → 409; `updatedAt` = now |
| PATCH | `/admin/questions/:id/status` | `adminWritingQuestionSetStatusSchema` | set 1 status (publish=`published`, ẩn=`draft`, restore=`draft`) |
| DELETE | `/admin/questions/:id` | — | soft-delete: set `status:'archived'` (implement = update, KHÔNG xóa doc) |
| PATCH | `/admin/questions/bulk-status` | `adminWritingQuestionsBulkStatusSchema` | bulk set status cho nhiều `ids` (dùng `updateMany` với `_id $in`) |

## Requirements

- [ ] Validate mọi query/body bằng zod `safeParse` → `BadRequestException({message,issues})` (đúng pattern admin.controller.ts:43-49).
- [ ] Service dùng `@Inject(MONGO_DB)` `Db`, collection `'writing_questions'`, `ObjectId.isValid` guard cho `:id`.
- [ ] Create: build doc `{...body, status:'draft', sourceName:'admin', contentHash, createdAt:now, updatedAt:now}` — KHÔNG set `rawPayload`/`importedAt`; bắt duplicate-key (`error.code === 11000`) → `ConflictException`.
- [ ] Update: fetch doc, merge, nếu bất kỳ field trong hash-input (`task,type,title,prompt,imageUrl,sourceUrl`) thay đổi → recompute hash; `findOneAndUpdate` với `$set`; bắt E11000 → 409; không tồn tại → `NotFoundException`.
- [ ] Set-status / bulk-status / delete: chỉ đổi `status` + `updatedAt` (không đụng hash).
- [ ] List response map doc → `AdminWritingQuestionResponse` (không lộ `rawPayload`/`contentHash`), sort mặc định `updatedAt: -1` hoặc `createdAt: -1`.
- [ ] Thêm index `{ status: 1, createdAt: -1 }` (createIndex idempotent).

## Implementation Steps

1. Service: viết `list`, `create`, `update`, `setStatus`, `bulkSetStatus`, `archive` (archive gọi setStatus 'archived').
2. Hash helper: import `createWritingQuestionContentHash`; lưu ý input là `NormalizedWritingQuestionRecord` — chuẩn hóa các field text trước khi hash (helper đã normalize whitespace).
3. Controller: 6 handler theo bảng trên, delegate service, trả typed contracts.
4. Đăng ký controller + provider trong `admin.module.ts`; đảm bảo `DatabaseModule`/`MONGO_DB` provider có sẵn cho AdminModule (admin-users.service đã dùng — tái dùng cùng import).
5. Thêm index trong `ensure-writing-question-indexes.ts`.
6. Tests: unit service (create dup→409, update recompute+dup→409, list filter/exclude archived, bulkSetStatus updateMany); guard-wiring (endpoint có `AuthGuard,AdminGuard`).

## Todo

- [ ] `admin-writing-questions.service.ts`
- [ ] `admin-writing-questions.controller.ts`
- [ ] Register trong `admin.module.ts`
- [ ] Index `{status:1,createdAt:-1}`
- [ ] Service unit tests + guard-wiring test
- [ ] `pnpm --filter @writebuddy/api test` + `typecheck` xanh

## Success Criteria

- [ ] Non-admin → 403, chưa auth → 401 trên mọi endpoint (test).
- [ ] Create trùng nội dung → 409 (không phải 500).
- [ ] Update đổi prompt câu A trùng câu B → 409; đổi nội dung không trùng → hash mới, 200.
- [ ] List mặc định không có `archived`; `?status=archived` trả archived.
- [ ] Public `GET /writing-questions` không đổi hành vi.

## Risk Assessment

- **Risk (medium):** cho sửa `prompt` của câu đã có submission → bài chấm cũ tham chiếu đề đã đổi. Mitigation: `grading_results` snapshot đề bài riêng lúc chấm (giả định confidence medium). Nếu sai (bài chấm đọc live prompt), cân nhắc cấm sửa `prompt` khi câu đã có submission thay vì versioning. Signal: review dữ liệu grading_results ở Phase 5. → Open question ở plan.md.
- **Risk:** admin-created doc bị importer re-match hash sẽ bị `$set` đè `sourceName`/nội dung (sau fix Phase 1, `status` an toàn). Ghi nhận là known behavior, chấp nhận.
- **Risk:** E11000 error shape khác nhau giữa driver versions — bắt cả `error.code === 11000` và message chứa 'E11000' để chắc chắn.
