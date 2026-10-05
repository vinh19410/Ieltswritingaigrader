---
title: "Content editor role — scoped admin access to /admin/questions"
description: "Thêm role 'content-editor' (env CONTENT_EDITOR_USER_IDS) chỉ được truy cập section /admin/questions để research và bổ sung bài vào nguồn bài tập; role 'admin' giữ toàn quyền."
status: completed
priority: P1
effort: ~1d
issue: "265"
branch: feat/265-content-editor-role
tags: [auth, rbac, admin, api, web]
created: 2026-10-05
---

# Content editor role — scoped admin access to /admin/questions

## Overview

Hiện tại hệ thống chỉ có một "role": admin, định nghĩa bằng env `ADMIN_USER_IDS` (CSV Clerk user IDs), fail-closed, kiểm bởi `AdminGuard` trên mọi controller `/admin/*`. Plan này thêm role `content-editor`: một người phụ trách research và bổ sung câu hỏi vào nguồn bài tập, chỉ truy cập được section `/admin/questions` (bao gồm detail, crawl, learning surfaces, publish workflow), không thấy usage dashboard, feedback inbox, users console.

Approach: mở rộng pattern env hiện có (KISS, nhất quán codebase) — thêm `CONTENT_EDITOR_USER_IDS`, biến `AdminGuard` thành role-aware qua metadata decorator `@RequireAdminRoles(...)`, mặc định `['admin']` khi không khai báo (giữ nguyên hành vi các controller không đụng tới). API `GET /admin/me` trả về thêm `role` để web gate theo role.

## Design Decisions

| Quyết định | Lựa chọn | Lý do |
|---|---|---|
| Nơi lưu role | Env CSV (`CONTENT_EDITOR_USER_IDS`) | Nhất quán với `ADMIN_USER_IDS`; không thêm DB/migration; đổi role hiếm |
| Thay thế bị loại | Clerk `publicMetadata.role` | Tốt hơn về tự phục vụ nhưng cần đổi kiến trúc auth hiện tại — ghi nhận làm future option |
| Phạm vi phân quyền | Section-level (`/admin/questions*`) | Đúng yêu cầu "chỉ được access vào /admin/questions"; không phân quyền theo từng action |
| User nằm cả 2 list | Role `admin` thắng | Admin là superset, tránh mơ hồ |
| Env cache lúc startup | Giữ nguyên (như hiện trạng) | Đổi env có hiệu lực sau restart — tái sử dụng semantics đã documented |
| `AdminRole` nguồn thật | Contracts duy nhất (`adminRoleSchema` z.enum) | API đã phụ thuộc contracts; tránh 2 định nghĩa drift khi thêm role mới |
| Web thấy `role` thiếu/lạ | Coi như `admin` (backward-compat) | Deploy web/API độc lập (static bundle vs container); API là ranh giới bảo mật thật; giữ tiêu chí "admin không bị thay đổi quyền" trong cửa sổ deploy skew. Content-editor + API cũ → 403 tại `/admin/me` → nhánh error sẵn có → an toàn |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [API roles + contracts](./phase-01-api-roles.md) | Pending |
| 2 | [Web role-aware gate + sidebar](./phase-02-web-role-gate.md) | Pending |
| 3 | [Config, docs & verification](./phase-03-config-docs-verification.md) | Pending |

## Success Criteria

- [ ] User trong `CONTENT_EDITOR_USER_IDS` (không nằm trong `ADMIN_USER_IDS`): gọi được mọi route `/admin/questions*`, bị 403 tại `/admin/usage-stats`, `/admin/feedback*`, `/admin/users*`
- [ ] `GET /admin/me` trả `{ ok: true, role: 'admin' | 'content-editor' }`
- [ ] Web: content-editor vào `/admin` hay `/admin/feedback`, `/admin/users` bị redirect về `/admin/questions`; sidebar chỉ còn mục "Questions"
- [ ] Admin hiện tại không bị thay đổi quyền (superset)
- [ ] Fail-closed giữ nguyên: env rỗng → không ai vào được
- [ ] `pnpm run typecheck && pnpm test` xanh; docs/env.example cập nhật

## Dependencies

- Không blocks/chblockedBy plan nào. Nhánh triển khai từ `develop`.
- Vận hành sau deploy: thêm Clerk user ID của content editor vào `CONTENT_EDITOR_USER_IDS` trên Render/VPS + restart API.

## Red Team Review

### Session — 2026-10-05
**Findings:** 11 sau dedupe (10 accepted, 1 rejected)
**Severity breakdown:** 1 Critical, 4 High, 6 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Phase 2 test strategy sai: repo dùng `node:test` + `renderToStaticMarkup`, không có vitest/testing-library; `renderToStaticMarkup` không chạy `useEffect` nên redirect không test được component-level | Critical | Accept | Phase 2 — rút logic ra pure helpers (`isAdminSectionAllowed`, `adminNavItemsForRole`) test bằng node:test; bỏ test redirect component-level; không thêm deps mới |
| 2 | `role === undefined` (web mới + API cũ, deploy skew) chưa định nghĩa → có thể khóa admin hiện tại khỏi usage dashboard | High | Accept | plan.md Design Decisions + Phase 2 — undefined/unrecognized → coi như `admin`; test case `role: undefined` |
| 3 | Contracts test hiện có `parses admin me response` parse `{ok:true}` sẽ gãy khi `role` required | High | Accept | Phase 1 — sửa case thành `parse({ ok: true, role: 'admin' })`; `role` bắt buộc, không `.optional()` |
| 4 | Inject `Reflector` vào `AdminGuard` gãy 100% case `admin.guard.test.ts` hiện có (constructor 1 tham số, mock context thiếu `getHandler`/`getClass`) | High | Accept | Phase 1 — thêm test files vào Modify list; mock ExecutionContext đầy đủ; giữ case fail-closed |
| 5 | Scope content-editor quá rộng (publish/archive/remove-watermark/crawl/generate-*) + thiếu audit attribution | High | Reject | Đảo ngược quyết định user: issue #265 liệt kê rõ "crawl, publish, upload image" trong scope và non-goals chốt "section-level grant, không phân quyền per-action". Audit stamping `operatorUserId` cho mutate handlers là scope mới → đề xuất follow-up issue riêng |
| 6 | `AdminRole` định nghĩa trùng 2 nơi (contracts + `apps/api/src/auth/admin-role.ts`) → drift khi thêm role | Medium | Accept | Phase 1 — contracts là nguồn duy nhất; bỏ `admin-role.ts`; API import type/const từ contracts |
| 7 | Docs list Phase 3 sai: README không chứa `ADMIN_USER_IDS`; thiếu `docs/codebase-summary.md` (:51 "no browser-side allowlist" sẽ sai sau Phase 2, :111) và `docs/project-overview-pdr.md` (FR17 :80) | Medium | Accept | Phase 3 — sửa Modify list; vẫn cập nhật README đoạn mô tả console (đổi sang 2 role) |
| 8 | Query cache `["admin","me"]` không scope theo user — role user trước tái dùng khi đổi tài khoản trong 60s (`staleTime`, `refetchOnWindowFocus:false`) | Medium | Accept | Phase 2 — thêm Clerk `userId` vào queryKey |
| 9 | Test strategy Phase 1 chỉ là wiring reflection — không test nào thực thi `me()` trả đúng role | Medium | Accept | Phase 1 — thêm unit test thực thi `AdminController.me()` với request có/không `adminRole`; `ADMIN_ROLES_METADATA` export const duy nhất (bắt buộc, không tùy chọn) |
| 10 | Redirect bằng effect → children mount 1 frame + bắn request 403; `navigate` không `replace:true` → xoắn back-button | Medium | Accept | Phase 2 — chặn render trước khi redirect (không mount children khi role mismatch), `navigate(..., { replace: true })` |
| 11 | `AdminRoleContext` không spec default value + hành vi consumer khi role null/loading | Medium | Accept | Phase 2 — context default `null`; `useAdminRole()` trả `null` ngoài Provider; sidebar chỉ render khi role resolve (role `null` → nav rỗng) |

### Whole-Plan Consistency Sweep

- Files reread: plan.md, phase-01-api-roles.md, phase-02-web-role-gate.md, phase-03-config-docs-verification.md (sau khi apply findings 1–11).
- Decision deltas checked: 5 — (a) bỏ `admin-role.ts`, contracts là nguồn duy nhất; (b) `role` undefined → admin phía web; (c) test web = node:test pure helpers, không thêm vitest/jsdom/testing-library; (d) redirect render-block + `replace:true`; (e) queryKey `["admin","me",userId]`.
- Reconciled stale references: phase-01 (Create list, steps 1–2, Todo, Risk), phase-02 (Key Insights, ma trận, Requirements, Related Files, Todo, Architecture), phase-03 (Related Files list) — chi tiết trong từng phase file.
- Unresolved contradictions: 0.
