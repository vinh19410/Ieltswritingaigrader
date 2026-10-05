---
title: Plan content-editor role cho admin console
date: 2026-10-05
summary: "Lập plan 261005-0606 thêm role content-editor (env CONTENT_EDITOR_USER_IDS) chỉ truy cập /admin/questions; issue #265"
---

# Plan content-editor role cho admin console

## What happened
Chạy /ak:plan --github cho yêu cầu thêm role phụ trách content, chỉ được access /admin/questions để research + bổ sung bài vào nguồn bài tập.

- Khảo sát xác nhận kiến trúc auth hiện tại: không có role system — admin = Clerk user ID trong env `ADMIN_USER_IDS`, kiểm bởi `AdminGuard` (fail-closed, parse env 1 lần lúc startup) tại `apps/api/src/auth/admin.guard.ts`; web chỉ là client qua `AdminGate` gọi `/admin/me`.
- Quyết định thiết kế: mở rộng pattern env (thêm `CONTENT_EDITOR_USER_IDS`) thay vì Clerk `publicMetadata.role` — KISS, nhất quán codebase, đổi role hiếm; Clerk metadata ghi nhận là future option.
- Phân quyền section-level: `AdminGuard` thành role-aware qua decorator `@RequireAdminRoles` + Reflector, default `['admin']` giữ nguyên hành vi `ai-usage-stats`/feedback/users; `/admin/me` trả thêm `role`; `AdminGate` web redirect content-editor về `/admin/questions` + sidebar lọc theo role.
- Deliverables: plan `plans/261005-0606-content-editor-role/` (plan.md + 3 phases: API/contracts, web gate, config/docs), GitHub issue #265 (label ready to review), plan pinned active.

## Decision
- Role model env-based, admin superset thắng khi user nằm cả 2 list; giữ semantics cache-env-tới-restart (đã documented).
- Non-goals: không UI quản role, không phân quyền per-action trong questions, không migrate Clerk metadata.

## Next steps
- `/ak:cook plans/261005-0606-content-editor-role/plan.md` để triển khai (branch gợi ý `feat/265-content-editor-role`).
- Sau deploy: onboarding content editor = thêm Clerk user ID vào `CONTENT_EDITOR_USER_IDS` trên Render/VPS + restart API.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
