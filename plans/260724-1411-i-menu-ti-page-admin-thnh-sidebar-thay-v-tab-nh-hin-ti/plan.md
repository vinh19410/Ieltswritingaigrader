---
title: "đổi menu tại page \"/admin\" thành sidebar thay vì tab như hiện tại"
description: "Chuyển navigation của Admin Console từ tab ngang trên header sang sidebar trái, tái sử dụng pattern sidebar sẵn có của app chính."
status: pending
priority: P2
effort: "2h"
tags: [web, admin, ui, refactor]
created: 2026-07-24
---

# đổi menu tại page "/admin" thành sidebar thay vì tab như hiện tại

## Overview

Hiện `AdminShell` (`apps/web/src/app/admin-shell.tsx`) render menu điều hướng dưới dạng tab ngang trong `<header>`. App chính (`AppShell` + `AppSidebarMenu`) đã dùng sidebar trái collapsible dựa trên bộ primitive `components/ui/sidebar`. Plan này chuyển admin sang cùng mô hình sidebar trái để đồng nhất UX, không thay đổi route hay logic phân quyền.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Menu admin hiển thị dạng sidebar trái thay cho tab ngang | P1 |
| 2 | Tái sử dụng primitive `components/ui/sidebar`, đồng nhất pattern với `AppShell` | P2 |
| 3 | Giữ nguyên active-state, điều hướng, responsive (mobile drawer), và AdminGate | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Admin sidebar navigation](./phase-01-start.md) | pending |

## Success Criteria

- [ ] `/admin` và `/admin/feedback` điều hướng qua sidebar trái, không còn tab ngang trên header
- [ ] Active-state đúng: `/admin` khớp exact, `/admin/feedback` khớp prefix
- [ ] Mobile: sidebar thu vào drawer, mở bằng `SidebarTrigger`
- [ ] "Back to student app" vẫn truy cập được
- [ ] `pnpm --filter @writebuddy/web typecheck` và build web pass, không regress trang usage/feedback

## Open Questions

- None — icons mặc định `BarChart3` / `Inbox` đã confirm (issue #76).

## Validation Log

### Verification Results
- Claims checked: 5
- Verified: 5 | Failed: 0 | Unverified: 0
- Tier: Light
- Failures: none
- Evidence:
  - `AdminShell` + tab NAV: `apps/web/src/app/admin-shell.tsx:9-49`
  - `admin.tsx` wraps `AdminGate` > `AdminShell`: `apps/web/src/routes/admin.tsx`
  - `AppShell` uses `SidebarProvider` + `SidebarInset` + mobile `SidebarTrigger`: `apps/web/src/app/app-shell.tsx:38-51`
  - `WriteBuddyIcon`: `apps/web/src/app/components/writebuddy-logo.tsx:11`
  - Sidebar primitives export: `apps/web/src/app/components/ui/sidebar.tsx`

### Decisions (vibe autonomous, from issue #76)
- Icons: keep `BarChart3` + `Inbox`
- Pattern: admin owns dedicated `AdminSidebarMenu` with `Link` + `asChild` (not props-driven like student `AppSidebarMenu`); deliberate for simpler 2-item admin nav
- Shared `sidebar_state` cookie: accept as known UX tradeoff (reuse primitive, YAGNI namespace)
- Docs: update architecture/codebase-summary lines that still say admin has no left sidebar

### Whole-Plan Consistency Sweep
- Unresolved contradictions: 0
- Applied: red-team accepted findings into phase-01 (nested main → div, mobile close wiring, docs step, risk notes)

## Red Team Review

| Finding | Severity | Disposition | Rationale |
|---------|----------|-------------|-----------|
| Mobile drawer close unspecified for Link+asChild | High | Accept | Real wiring gap vs AppSidebarMenu button pattern |
| Nested `<main>` inside SidebarInset | High | Accept | SidebarInset is already `<main>`; match AppShell `<div>` |
| Docs still say admin has no sidebar | High | Accept | Update `system-architecture.md` + `codebase-summary.md` |
| Clarify not literal mirror of AppSidebarMenu | High | Accept | Document Link+asChild as deliberate admin pattern |
| Shared sidebar cookie bleed | Medium | Reject | Same-origin UX preference only; not auth boundary; YAGNI |
| Extra AdminGate regression test | Medium | Reject | AdminGate parent unchanged; gate still wraps shell |
| Mobile one-tap → drawer tradeoff | Medium | Accept (note) | Document accepted tradeoff; matches product ask |
| Desktop width for tables | Medium | Accept (criteria) | Add breakpoint visual check |

### Whole-Plan Consistency Sweep
- Unresolved contradictions: 0 after phase-01 updates

<!-- slug: i-menu-ti-page-admin-thnh-sidebar-thay-v-tab-nh-hin-ti -->