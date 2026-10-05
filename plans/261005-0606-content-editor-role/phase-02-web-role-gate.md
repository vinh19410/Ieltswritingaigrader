---
title: "Phase 2: Web role-aware gate + sidebar"
status: todo
---

# Phase 2: Web role-aware gate + sidebar

## Context Links

- Plan: [plan.md](./plan.md)
- Gate hiện tại: `apps/web/src/app/components/admin-gate.tsx` (binary check qua `fetchAdminMe`)
- Sidebar: `apps/web/src/app/components/admin-sidebar-menu.tsx` (NAV tĩnh 4 mục)
- Nav helpers: `apps/web/src/app/admin-nav.ts`
- API client: `apps/web/src/app/api-client.ts:652` (`fetchAdminMe`)

## Overview

- Priority: P1
- Current status: todo
- Web tiêu thụ `role` mới từ `/admin/me`: chặn route theo role ở `AdminGate` (điểm gate duy nhất bọc toàn bộ layout `/admin` trong `routes/admin.tsx`), lọc sidebar theo role, cung cấp role qua context.

## Key Insights

- `AdminGate` đã redirect 403/401 về `/questions` và là gate duy nhất cho mọi route `/admin/*` (layout `routes/admin.tsx:10-18` bọc `AdminShell`) → chỉ cần mở rộng logic ở đây, không phải sửa từng route.
- Content-editor chỉ được `/admin/questions` + `/admin/questions/*` (pathname === '/admin/questions' || startsWith '/admin/questions/'); mọi path admin khác (kể cả `/admin` usage dashboard) → redirect `/admin/questions`. Admin: giữ nguyên toàn quyền.
- `role` thiếu/không nhận dạng được (`undefined` — web mới + API cũ trong deploy skew, hoặc field lạ) → **coi như `admin`** (backward-compat; quyết định đã chốt trong plan.md Design Decisions). Content-editor gặp API cũ thì `/admin/me` trả 403 → rơi vào nhánh error hiện có → `/questions` (an toàn).
- `AdminMeResponse` type tự cập nhật qua contracts import — `api-client.ts` không cần đổi logic, chỉ hưởng type mới. Lưu ý: `fetchAdminMe` không validate runtime (`res.json()` thô) nên nhánh undefined ở trên là bắt buộc, type-only không đủ.
- Sidebar NAV hiện là mảng tĩnh trong component; thêm `roles: AdminRole[]` vào `AdminNavItem` (trong `admin-nav.ts`) rồi filter theo role từ context.
- **Test strategy (red-team #1):** `apps/web` chạy `node --import tsx --test` (`apps/web/package.json:12`), KHÔNG có vitest/@testing-library/jsdom; test `.tsx` hiện hành dùng `renderToStaticMarkup` — thứ **không chạy `useEffect`**, nên redirect component-level không test được với harness hiện tại. Vì vậy: rút toàn bộ logic quyết định ra **pure helpers** trong `admin-nav.ts` (`isAdminSectionAllowed(pathname, role)`, `adminNavItemsForRole(role)`) và test pure functions bằng `node:test` (pattern `admin-nav-active.test.ts`). KHÔNG thêm vitest/jsdom/testing-library (scope). Hành vi effect của `AdminGate` (gọi helper + navigate) không test tự động — chấp nhận, ranh giới bảo mật là API guard.
- Render-order (red-team #10): khi role đã resolve và mismatch → **không render children** (trả `null`) + `navigate` trong effect; khi mismatch chưa navigate xong vẫn giữ `null` để trang bị cấm không mount/bắn request 403. Mọi redirect thêm dùng `{ replace: true }` để không xoắn back-button.
- Query cache (red-team #8): `queryKey: ["admin","me"]` dùng chung app-level QueryClient — thêm Clerk `userId` vào key (`["admin","me",userId]`) để role user trước không dính sang user mới trong cửa sổ `staleTime: 60_000`.

## Requirements

- [ ] `AdminGate` đọc `role` từ `fetchAdminMe` và enforce ma trận route (bảng dưới) qua pure helper `isAdminSectionAllowed`
- [ ] `role` undefined/unrecognized → coi như `admin` (backward-compat, red-team #2)
- [ ] Role mismatch (content-editor vào section cấm) → KHÔNG render children + `navigate('/admin/questions', { replace: true })` (red-team #10)
- [ ] Role cung cấp cho cây component qua `AdminRoleContext` (file mới) — không prop-drilling qua AdminShell; context default `null`, `useAdminRole()` trả `null` khi dùng ngoài Provider (red-team #11)
- [ ] Sidebar chỉ render nav khi role đã resolve; role `null` → nav rỗng (red-team #11)
- [ ] queryKey `["admin","me",userId]` scope theo user (red-team #8)
- [ ] Sidebar ẩn mục không thuộc role: content-editor chỉ thấy "Questions"
- [ ] Không đổi hành vi cho role admin (regression risk chính)
- [ ] Vẫn redirect chưa đăng nhập → `/sign-in` và lỗi non-forbidden → `/questions` như hiện trạng

Ma trận redirect `AdminGate` (đóng gói trong `isAdminSectionAllowed(pathname, role)`):

| Đường vào | role admin | role content-editor | role undefined/unrecognized |
|---|---|---|---|
| `/admin` (usage) | xem bình thường | redirect `/admin/questions` | xem bình thường (coi như admin) |
| `/admin/questions`, `/admin/questions/*` | xem bình thường | xem bình thường | xem bình thường (coi như admin) |
| `/admin/feedback`, `/admin/users*` | xem bình thường | redirect `/admin/questions` | xem bình thường (coi như admin) |
| Chưa đăng nhập | → `/sign-in` (giữ nguyên) | → `/sign-in` (giữ nguyên) | → `/sign-in` (giữ nguyên) |
| Đang load role (pending) | spinner như hiện trạng, không render children | spinner như hiện trạng, không render children | spinner như hiện trạng, không render children |

## Architecture

```
routes/admin.tsx (layout)
└── AuthTokenProvider
    └── AdminGate  ← fetch /admin/me → { role } (queryKey ["admin","me",userId])
        ├── pending            → spinner (không render children)
        ├── isAdminSectionAllowed(pathname, resolveRole(me.data)) === false
        │     → return null + navigate('/admin/questions', { replace: true })
        └── AdminRoleContext.Provider value={role ?? null}
            └── AdminShell
                └── AdminSidebarMenu ← useAdminRole() → adminNavItemsForRole(role)
```

Trong đó `resolveRole(me)` = `me.role ?? 'admin'` khi `me.role` là string lạ hoặc thiếu (chuẩn hóa trước khi đưa vào helper/context).

## Related Code Files

- Create:
  - `apps/web/src/app/admin-role-context.ts` — `AdminRoleContext` (default `null`) + `useAdminRole()` hook (trả `AdminRole | null`)
- Modify:
  - `apps/web/src/app/components/admin-gate.tsx` — role enforcement (pure helper + render-block + `replace: true`) + Provider + queryKey thêm `userId`
  - `apps/web/src/app/admin-nav.ts` — `AdminNavItem` thêm `roles: AdminRole[]`; pure helpers `isAdminSectionAllowed(pathname, role)` + `adminNavItemsForRole(role)` + `resolveAdminRole(me)` (filter/redirect dùng chung, dễ test node:test; import type `AdminRole` từ contracts)
  - `apps/web/src/app/components/admin-sidebar-menu.tsx` — NAV thêm `roles`, filter qua helper
- Delete: none

## Implementation Steps

1. `admin-role-context.ts`: context (default `null`) + hook.
2. `admin-nav.ts`: thêm `roles` vào type + 3 pure helpers `isAdminSectionAllowed` / `adminNavItemsForRole` / `resolveAdminRole` (import type `AdminRole` từ contracts).
3. `admin-gate.tsx`: queryKey thêm `userId`; đọc `meQuery.data.role` qua `resolveAdminRole`; role resolved + `!isAdminSectionAllowed` → render `null` + `navigate('/admin/questions', { replace: true })`; bọc children bằng Provider.
4. `admin-sidebar-menu.tsx`: mỗi item NAV khai báo `roles`; render list từ `adminNavItemsForRole`.
5. Tests (xem Todo) — node:test trên pure helpers.

## Todo List

- [x] Context + hook file mới (default `null`)
- [x] `admin-nav.ts`: type + `isAdminSectionAllowed` + `adminNavItemsForRole` + `resolveAdminRole`
- [x] `admin-gate.tsx`: ma trận redirect (render-block + replace) + Provider + queryKey `userId`
- [x] `admin-sidebar-menu.tsx`: filter theo role (NAV data chuyển về `ADMIN_NAV_ITEMS` trong `admin-nav.ts`, sidebar giữ icon map)
- [x] `apps/web/test/admin-nav-admin-section.test.ts` (node:test, pure): `isAdminSectionAllowed` ma trận đầy đủ — content-editor: `/admin` false, `/admin/questions` true, `/admin/questions/xyz` true, `/admin/feedback` false, `/admin/users` false; admin: tất cả true; role undefined → true mọi path (backward-compat) — kèm `resolveAdminRole` fallback matrix
- [x] `apps/web/test/admin-nav-items-for-role.test.ts` (node:test, pure): content-editor chỉ thấy Questions; admin thấy cả 4; role `null` → rỗng
- [x] NAV roles config assertion nằm trong `admin-nav-items-for-role.test.ts` — thay cho sidebar markup test: `AdminSidebarMenu` cần SidebarProvider + router context nên `renderToStaticMarkup` không render được; config + filter pure đã cover đủ
- [x] `admin-nav-active.test.ts` — không cần sửa: type change không ảnh hưởng fixture (268 web tests xanh)
- [x] KHÔNG viết component-level redirect test (harness không chạy effect — red-team #1); KHÔNG thêm vitest/jsdom/testing-library

## Success Criteria

- `pnpm --filter @writebuddy/web test` xanh.
- Typecheck pass.
- Thủ công (dev env, 2 env lists): đăng nhập bằng tài khoản content-editor → landing `/admin/questions`, sidebar 1 mục, gõ tay `/admin/feedback` bị đẩy về `/admin/questions` (không thấy flash trang 403); tài khoản admin không đổi hành vi; đổi tài khoản admin↔editor trong 60s không thấy role cũ.

## Risk Assessment

- Redirect loop: content-editor bị redirect về `/admin/questions` nhưng gate từ chối chính route đó → không xảy ra vì `/admin/questions*` luôn allowed; test chốt case này.
- `role` undefined do deploy skew web-trước-API → coi như admin, admin hiện tại không bị ảnh hưởng (red-team #2); content-editor + API cũ ăn 403 tại `/admin/me` → nhánh error → `/questions`.
- Effect-redirect chỉ chạy sau resolve → trong 1 frame trước navigate, gate render `null` (không mount children) nên không bắn request 403 (red-team #10).
- `staleTime: 60_000` của meQuery — role đổi giữa chừng (env + restart) chỉ cập nhật sau refetch; chấp nhận (ops hiếm). Đổi tài khoản đã xử lý bằng queryKey `userId` (red-team #8).

## Security Considerations

- Web gate chỉ là UX; ranh giới bảo mật là `AdminGuard` phía API (phase 1) — không dựa vào redirect để bảo vệ.
- Nhánh "undefined → admin" chỉ nới lỏng UX phía web; API vẫn 403 mọi route content-editor — không tạo lỗ hổng.
- Không lưu role vào localStorage; role sống trong query cache (scoped theo userId) + context.

## Next Steps

- Phase 3: env docs + xác minh toàn diện.
