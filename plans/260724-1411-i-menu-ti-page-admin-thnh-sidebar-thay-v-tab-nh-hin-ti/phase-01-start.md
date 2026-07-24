---
phase: 1
title: "Admin sidebar navigation"
status: pending
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Admin sidebar navigation

## Overview

Chuyển `AdminShell` từ tab-nav ngang sang layout sidebar trái, tái sử dụng bộ primitive `components/ui/sidebar` và bám sát layout shell của `AppShell` (`SidebarProvider` + inset + mobile trigger). Không đổi route, không đổi `AdminGate`/`AuthTokenProvider`.

## Requirements

- Functional:
  - 2 mục điều hướng giữ nguyên: `Usage / Cost` (`/admin`, exact) và `Feedback inbox` (`/admin/feedback`, prefix).
  - Active-state highlight đúng như hiện tại.
  - Link "Back to student app" (`/questions`) vẫn hiển thị và hoạt động.
  - Mobile: sidebar collapse thành drawer, mở bằng `SidebarTrigger`; chọn mục nav phải đóng drawer.
- Non-functional:
  - Đồng nhất visual/behavior với sidebar app chính (collapsible `icon`, tooltip khi thu gọn).
  - Không thêm dependency mới; chỉ dùng primitive và lucide icon đã có.
  - Cập nhật docs kiến trúc mô tả admin layout (bỏ claim "no left sidebar").

## Architecture

- `admin.tsx` giữ nguyên: `AuthTokenProvider > AdminGate > AdminShell`.
- `AdminShell` bọc trong `SidebarProvider` > (`AdminSidebarMenu` + `SidebarInset`), giống `AppShell`.
- Tách menu ra `admin-sidebar-menu.tsx`. **Không** mirror props/`onClick`+`navigate` của `AppSidebarMenu` — admin dùng `Link` + `SidebarMenuButton asChild` vì chỉ có 2 route cố định, active-state đọc pathname trong menu (đơn giản hơn AppSection abstraction).
- Active-state: `useRouterState` pathname với logic `exact`/prefix của `NAV` hiện tại.
- Inner content wrapper trong `SidebarInset` phải là `<div>` (không `<main>`) vì `SidebarInset` đã render `<main>`.

Data flow: pathname → tính active cho từng item → `SidebarMenuButton isActive` + `asChild` bọc `Link` của TanStack Router; `onClick` trên `SidebarMenuButton` gọi `setOpenMobile(false)` khi mobile (Slot merge vào Link).

## Related Code Files

- Create: `apps/web/src/app/components/admin-sidebar-menu.tsx` — sidebar menu admin (header brand, nav items, footer "Back to student app").
- Modify: `apps/web/src/app/admin-shell.tsx` — thay header tab-nav bằng `SidebarProvider` + `AdminSidebarMenu` + `SidebarInset`; giữ Outlet trong inset; thêm mobile header với `SidebarTrigger`.
- Modify: `docs/system-architecture.md` — cập nhật mô tả admin web surface (có sidebar riêng, không phải student sidebar).
- Modify: `docs/codebase-summary.md` — cập nhật dòng Admin layout.

## Implementation Steps

1. Tạo `admin-sidebar-menu.tsx`:
   - Import từ `./ui/sidebar`: `Sidebar, SidebarHeader, SidebarSeparator, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarFooter, SidebarRail, useSidebar`.
   - Import `Link, useRouterState` từ `@tanstack/react-router`; icon `BarChart3`, `Inbox`, `ArrowLeft` từ `lucide-react`; `WriteBuddyIcon` từ `./writebuddy-logo`.
   - Định nghĩa `NAV = [{ to: "/admin", label: "Usage / Cost", icon: BarChart3, exact: true }, { to: "/admin/feedback", label: "Feedback inbox", icon: Inbox, exact: false }]`.
   - Tính `active` bằng đúng logic hiện tại; render `SidebarMenuButton asChild isActive tooltip` bọc `Link`.
   - Gắn `onClick={() => { if (isMobile) setOpenMobile(false); }}` trên `SidebarMenuButton` để Slot merge vào `Link` (không copy `onClick`+`navigate` của `AppSidebarMenu`).
   - `SidebarHeader`: `WriteBuddyIcon` + "WriteBuddy Ops" (eyebrow) + "Admin Console".
   - `SidebarFooter`: `Link to="/questions"` với icon `ArrowLeft` + "Back to student app" (cũng đóng mobile drawer khi tap).
   - `Sidebar collapsible="icon"`, kèm `SidebarRail`.
2. Refactor `admin-shell.tsx`:
   - Xóa khối `<header>` chứa `<nav>` tab và mảng `NAV` cũ.
   - Bọc bằng `SidebarProvider` > `<AdminSidebarMenu />` + `SidebarInset`.
   - Trong `SidebarInset`: mobile header (`md:hidden`) chứa `SidebarTrigger` + tiêu đề ngắn; wrapper `<div class="mx-auto max-w-7xl ...">` (không `<main>`) giữ `<Outlet/>`.
3. Kiểm tra không còn import thừa (`cn` nếu không dùng nữa).
4. Cập nhật docs:
   - `docs/system-architecture.md`: admin có left sidebar riêng (`AdminSidebarMenu`), vẫn tách khỏi student `AppSidebarMenu`; không có link admin trong student sidebar.
   - `docs/codebase-summary.md`: Admin layout dùng sidebar riêng, không phải student sidebar.

<!-- Updated: Red Team — nested main→div, Link onClick close, docs step, clarify non-mirror -->

## Success Criteria

- [x] Menu admin render dạng sidebar trái, không còn tab ngang trên header
- [x] Active highlight đúng cho `/admin` (exact) và `/admin/feedback` (prefix)
- [x] "Back to student app" hoạt động
- [x] Mobile: `SidebarTrigger` mở/đóng drawer; chọn nav item đóng drawer
- [x] Desktop ~1280–1440px: usage table / feedback layout không overflow xấu sau khi mất ~16rem sidebar
- [x] Docs architecture/codebase-summary phản ánh admin sidebar riêng
- [x] `pnpm --filter @writebuddy/web typecheck` pass; trang usage & feedback không regress

## Risk Assessment

- Rủi ro thấp: chỉ ảnh hưởng layout admin, không đụng data/logic phân quyền (`AdminGate` giữ nguyên).
- Mobile: mất one-tap nav (tabs luôn hiện) → phải mở drawer; tradeoff chấp nhận để đồng nhất UX với app chính.
- Shared cookie `sidebar_state` với student app: collapse preference có thể dùng chung — chấp nhận, không namespace.
- Rủi ro nhỏ: khác biệt visual so với kỳ vọng (icon/label). Mitigation: giữ label y hệt.
- Rollback: revert 2 file code + docs edits; xóa `admin-sidebar-menu.tsx`.
