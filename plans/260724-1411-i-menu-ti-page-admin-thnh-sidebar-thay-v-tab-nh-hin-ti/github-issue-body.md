## Summary

Chuyển navigation của Admin Console (`/admin`) từ tab ngang trên header sang **sidebar trái collapsible**, tái sử dụng bộ primitive `apps/web/src/app/components/ui/sidebar` và bám sát pattern sẵn có của `AppShell` + `AppSidebarMenu`. Không đổi route, không đổi `AdminGate`/`AuthTokenProvider`.

## Branch

`develop`

## Plan

- Plan index: [`plans/260724-1411-i-menu-ti-page-admin-thnh-sidebar-thay-v-tab-nh-hin-ti/plan.md`](./plans/260724-1411-i-menu-ti-page-admin-thnh-sidebar-thay-v-tab-nh-hin-ti/plan.md)
- Phase 1: [`plans/260724-1411-i-menu-ti-page-admin-thnh-sidebar-thay-v-tab-nh-hin-ti/phase-01-start.md`](./plans/260724-1411-i-menu-ti-page-admin-thnh-sidebar-thay-v-tab-nh-hin-ti/phase-01-start.md)

Brainstorm report: None found

## Scope

- Create: `apps/web/src/app/components/admin-sidebar-menu.tsx`
- Modify: `apps/web/src/app/admin-shell.tsx`

## Acceptance Criteria

- [ ] `/admin` và `/admin/feedback` điều hướng qua sidebar trái, không còn tab ngang trên header
- [ ] Active-state đúng: `/admin` khớp exact, `/admin/feedback` khớp prefix
- [ ] Mobile: sidebar thu vào drawer, mở bằng `SidebarTrigger`
- [ ] "Back to student app" vẫn truy cập được
- [ ] `pnpm --filter @writebuddy/web typecheck` và build web pass, không regress trang usage/feedback

## Open Questions

- Có cần icon riêng cho từng mục menu không? Mặc định: `BarChart3` (Usage/Cost), `Inbox` (Feedback inbox).
