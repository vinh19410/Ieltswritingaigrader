---
title: "Phase 1: API roles + contracts"
status: todo
---

# Phase 1: API roles + contracts

## Context Links

- Plan: [plan.md](./plan.md)
- Guard hiện tại: `apps/api/src/auth/admin.guard.ts`, `apps/api/src/auth/admin-user-ids.ts`
- Controller chịu tác động: `apps/api/src/admin/admin.controller.ts`, `apps/api/src/admin/admin-writing-questions.controller.ts`, `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts`
- Contracts: `packages/contracts/src/feedback-contracts.ts` (`adminMeResponseSchema`)

## Overview

- Priority: P1
- Current status: todo
- Thêm role `content-editor` phía API: env `CONTENT_EDITOR_USER_IDS`, `AdminGuard` role-aware qua metadata, `/admin/me` trả role, chỉ `/admin/questions*` mở cho content-editor.

## Key Insights

- `AdminGuard` parse env 1 lần trong constructor (cache tới khi restart) — giữ nguyên semantics, chỉ thêm set thứ hai.
- `AdminGuard` đang gắn ở class-level trên 3 controller: `admin` (`admin.controller.ts:30-31`), `admin/questions` (`admin-writing-questions.controller.ts:71-72`), `admin/usage-stats` (`ai-usage-stats.controller.ts:7-8`). Default metadata `['admin']` giúp `ai-usage-stats` và các route feedback/users giữ hành vi không phải sửa gì.
- `GET /admin/me` nằm trong `AdminController` (admin-only class-level) → cần decorator per-route mở cho cả 2 role.
- `AdminMeResponse` hiện là `{ ok: literal(true) }` ở `feedback-contracts.ts:101-104` — thêm field `role` (additive nhưng **bắt buộc**, không `.optional()`).
- Fail-closed hiện có phải giữ: env rỗng/whitespace → set rỗng → 403.
- `AdminRole` định nghĩa duy nhất ở contracts (`adminRoleSchema` z.enum + type derive); API import từ `@writebuddy/contracts` (đã là dependency hiện hành — `admin.controller.ts:11-24`). Không tạo file type song song để tránh drift. `ADMIN_ROLES_METADATA` là export const duy nhất trong decorator file, guard import dùng chung (cấm hardcode string 2 nơi).
- Cấm gọi `@RequireAdminRoles()` không tham số: array rỗng sẽ không rơi vào default `['admin']` (toán tử `??` không bắt array rỗng) → fail-closed toàn route. Decorator nên normalize rỗng → `['admin']` phòng ngừa.
- Test hiện có sẽ gãy khi đổi guard, phải sửa cùng lúc (xem Modify list): `admin.guard.test.ts` khởi tạo `new AdminGuard(mockConfig(...))` 1 tham số + mock context chỉ có `switchToHttp()` (`admin.guard.test.ts:8-22`) → sau khi inject `Reflector` và gọi `getAllAndOverride`, mọi case hiện có cần mock ExecutionContext đầy đủ (`getHandler`, `getClass`); contracts test `parses admin me response` parse `{ ok: true }` (`feedback-contracts.test.ts:151-154`) → sửa thành `parse({ ok: true, role: 'admin' })`.

## Requirements

- [ ] Role model: `admin` > `content-editor`; user trong cả 2 list → `admin`
- [ ] `CONTENT_EDITOR_USER_IDS`: CSV Clerk user IDs, parse giống `ADMIN_USER_IDS`, fail-closed
- [ ] Decorator `@RequireAdminRoles(...roles)` + `Reflector.getAllAndOverride` (handler override class); `ADMIN_ROLES_METADATA` là const duy nhất export từ decorator file
- [ ] Không khai báo metadata → mặc định `['admin']` (decorator normalize lời gọi rỗng về default)
- [ ] `AdminRole` type + giá trị enum định nghĩa duy nhất ở contracts; API chỉ import, không khai báo song song
- [ ] `/admin/me` → `{ ok: true, role }`; route này cho phép cả 2 role
- [ ] `AdminWritingQuestionsController` class-level cho phép `['admin', 'content-editor']` (toàn bộ 20 handler: list, crawl, crawl-status, detail, surfaces read/write, create, upload-image, bulk-status, update, status, archive, remove-watermark, generate-*)
- [ ] `AdminController` (feedback, users) và `AiUsageStatsController` giữ admin-only
- [ ] Guard gắn `adminRole` lên `AuthenticatedRequest` cho controller đọc

## Architecture

```
Request → AuthGuard (Clerk) → AdminGuard
  AdminGuard:
    role = userId ∈ ADMIN_USER_IDS ? 'admin'
         : userId ∈ CONTENT_EDITOR_USER_IDS ? 'content-editor' : null
    role == null                        → 403 (fail-closed)
    role ∉ Reflector.getAllAndOverride(ADMIN_ROLES_METADATA, [handler, class]) ?? ['admin'] → 403
    request.adminRole = role → next
```

## Related Code Files

- Create:
  - `apps/api/src/auth/require-admin-roles.decorator.ts` — `ADMIN_ROLES_METADATA` key (export const duy nhất) + `@RequireAdminRoles()` (SetMetadata, normalize lời gọi rỗng về `['admin']`)
- Modify:
  - `apps/api/src/auth/admin-user-ids.ts` — hàm parse CSV dùng chung, thêm `parseContentEditorUserIds` (wrapper giữ `parseAdminUserIds` cho test cũ)
  - `apps/api/src/auth/admin.guard.ts` — role resolution + reflector allow-list + gắn `request.adminRole`; import `ADMIN_ROLES_METADATA` từ decorator file, type `AdminRole` từ contracts
  - `apps/api/src/auth/authenticated-request.interface.ts` — thêm `adminRole?: AdminRole` (type từ contracts)
  - `apps/api/src/auth/auth.module.ts` — cung cấp guard như hiện trạng nếu có provider list
  - `apps/api/src/admin/admin.controller.ts` — `/admin/me` trả role + decorator `@RequireAdminRoles('admin', 'content-editor')`
  - `apps/api/src/admin/admin-writing-questions.controller.ts` — class-level `@RequireAdminRoles('admin', 'content-editor')`
  - `packages/contracts/src/feedback-contracts.ts` — `adminRoleSchema` (z.enum) + `adminMeResponseSchema` thêm `role` (bắt buộc)
  - `packages/contracts/test/feedback-contracts.test.ts` — sửa case hiện có `parses admin me response` (:151-154) thành `parse({ ok: true, role: 'admin' })`; thêm case chặn role lạ
  - `apps/api/src/auth/admin.guard.test.ts` — mock `ConfigService` giữ nguyên; mock ExecutionContext đầy đủ (`switchToHttp` + `getHandler` + `getClass`); giữ case fail-closed env rỗng; thêm ma trận role
  - `apps/api/src/auth/admin-user-ids.test.ts` — parser mới (rỗng, whitespace, trùng, trim)
- Delete: none

Lưu ý: không tạo `apps/api/src/auth/admin-role.ts` — `AdminRole` sống ở contracts, tránh 2 nguồn thật (red-team #6).

## Implementation Steps

1. Contracts: thêm `adminRoleSchema = z.enum(['admin', 'content-editor'])`, export type `AdminRole` derive từ schema; mở rộng `adminMeResponseSchema` với `role: adminRoleSchema` (bắt buộc). Sửa ngay contracts test hiện có (parse `{ ok: true, role: 'admin' }`).
2. `require-admin-roles.decorator.ts` mới: `ADMIN_ROLES_METADATA` export const + decorator (normalize rỗng → `['admin']`).
3. `admin-user-ids.ts`: refactor parse CSV thành helper chung, thêm parser cho `CONTENT_EDITOR_USER_IDS`.
4. `admin.guard.ts`: inject `Reflector`; resolve role theo bảng trên; check allow-list; gắn `request.adminRole`. Cập nhật `admin.guard.test.ts` mock ExecutionContext đầy đủ cùng lúc.
5. `authenticated-request.interface.ts`: thêm field.
6. `admin.controller.ts`: `/admin/me` decorator + trả `role` từ `request.adminRole`.
7. `admin-writing-questions.controller.ts`: decorator class-level.
8. Tests (xem Todo) — bao gồm unit test thực thi `AdminController.me()` với request mock có/không `adminRole` (behavior, không chỉ wiring reflection).

## Todo List

- [x] Contracts schema + type `AdminRole` (nguồn duy nhất)
- [x] Decorator file (`ADMIN_ROLES_METADATA` const + decorator)
- [x] `admin-user-ids.ts` parser chung + parser mới
- [x] `AdminGuard` role-aware (+ gắn `request.adminRole`)
- [x] `/admin/me` trả role, mở cho content-editor
- [x] `AdminWritingQuestionsController` class-level metadata
- [x] `admin.guard.test.ts`: sửa mock ExecutionContext đầy đủ cho case hiện có; ma trận role (admin toàn quyền; content-editor qua questions; content-editor 403 usage-stats/feedback/users; fail-closed env rỗng; cả 2 list → admin)
- [x] `admin-user-ids.test.ts`: parser mới (rỗng, whitespace, trùng, trim)
- [x] `admin.controller.guard-wiring.test.ts`: `/admin/me` có metadata 2 role; feedback/users handler không override
- [x] `admin-writing-questions.controller.guard-wiring.test.ts`: class-level metadata 2 role
- [x] Behavior test `AdminController.me()`: request có `adminRole` → `{ ok: true, role }`; thiếu `adminRole` → role không undefined-lọt qua (guard chặn trước, handler vẫn an toàn)
- [x] Contracts test: sửa case hiện có + `adminMeResponseSchema` chặn role lạ; `role` required (không optional)

## Success Criteria

- `pnpm --filter @writebuddy/contracts test` và `pnpm --filter @writebuddy/api test` xanh (file guard/guard-wiring liên quan).
- Typecheck workspace pass.
- Thủ công: set 2 env local, gọi curl `/admin/me`, `/admin/questions`, `/admin/users` với token content-editor → 200/200/403.

## Risk Assessment

- Reflector metadata đọc nhầm cấp (handler vs class) → test guard-wiring chốt cả 2 cấp; key metadata là const duy nhất nên không drift.
- Inject `Reflector` đổi shape dependency của guard → mọi test hiện có phải mock ExecutionContext đầy đủ (`getHandler`/`getClass`), nếu không sẽ TypeError hàng loạt; sửa test cùng commit với guard.
- Contracts `role` required làm gãy test parse cũ → sửa test trong cùng bước contracts.
- Route `/admin/questions/:id` nuốt literal path đã có test riêng — không đụng thứ tự khai báo route.

## Security Considerations

- Fail-closed: env thiếu/rỗng → không role nào (giữ nguyên hiện trạng).
- 403 message giữ `Admin access required` (không leak role nào thiếu).
- Không log user ID ra response lỗi.

## Next Steps

- Phase 2 tiêu thụ `role` từ `/admin/me`.
