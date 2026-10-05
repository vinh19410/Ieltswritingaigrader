---
title: "Ship content-editor role cho admin console"
date: 2026-10-05
summary: "Ship #265: role content-editor env-based vào develop beta v0.0.61 — 3 phases TDD, red-team 10/11 findings accepted, review 0 Critical/4 Minor, contracts 129/web 268/api 1167 pass"
---

# Ship content-editor role cho admin console

## What happened
Ship trọn vẹn feature role content-editor (issue #265) theo full pipeline:

- Worktree riêng `Ieltswritingaigrader-feat-265-content-editor-role` checkout từ `develop`, branch `feat/265-content-editor-role` — không đụng main repo, không conflict ai.
- Plan `261005-0606-content-editor-role` đã qua red-team: 11 findings, 10 accepted vào plan; 1 reject vì đảo ngược user decision (chi tiết ở mục Decision).
- Implement 3 phases TDD theo plan: (1) API/contracts — `AdminRole`, decorator `@RequireAdminRoles` + Reflector, `AdminGuard` role-aware fail-closed, `/admin/me` trả thêm `role`; (2) web gate — `AdminGate` redirect content-editor về `/admin/questions`, sidebar lọc theo role; (3) config/docs.
- Code review 2 subagents độc lập: 0 Critical / 0 Important / 4 Minor — đã xử lý 2 ngay, 2 còn lại đánh giá là không đáng churn.
- Ship beta: PR merge vào `develop`, bump version 0.0.61.

## Decision
- Role model env-based `CONTENT_EDITOR_USER_IDS`, giữ nhất quán pattern `ADMIN_USER_IDS` hiện có — KISS, đổi role là thao tác hiếm, không đáng để đưa Clerk metadata migration vào. Admin superset: user nằm cả 2 list thì quyền admin thắng.
- Web role-undefined → default admin: backward-compat có chủ đích. Lý do: API là ranh giới bảo mật thật (`AdminGuard` fail-closed, parse env 1 lần lúc startup); web chỉ là UX gating, client-side nào cũng có thể bị bypass nên không đặt nghĩa bảo mật lên nó.
- `AdminRole` single-source ở `contracts` — API và web import chung, tránh drift kiểu "web hiểu role này, API hiểu role kia".
- Reject đề xuất thu hẹp scope từ red-team vì nó đảo ngược user decision đã confirm trong issue #265. Scope là business decision — không auto-reverse, chỉ đổi khi user nói.

## Technical challenges
- Web test harness dùng node:test + `renderToStaticMarkup` — nó KHÔNG chạy useEffect, nên gate logic nằm trong effect thì không test trực tiếp được. Fix: rút pure helpers (logic quyết định redirect/filter sidebar) ra module riêng, test trực tiếp không cần effect. Bài học cũ mà mãi hay quên: nếu test khó viết, thường là code chưa tách phần pure ra.
- Guard test phải mock `ExecutionContext` với `getHandler`/`getClass` để Reflector đọc metadata đúng — mock thiếu method là Reflector nổ ngầm.
- Wiring metadata theo pattern handler-override-class: decorator đặt ở method override metadata đặt ở class. Cần test riêng để chắc default `['admin']` không bị mất khi controller không khai báo gì — hành vi cũ của `ai-usage-stats`/feedback/users phải giữ nguyên.

## Verification
- Tests pass: contracts 129 / web 268 / api 1167.
- Typecheck 5/5 pass.
- Chưa làm: manual verification matrix 2 role trên môi trường chạy thật (chờ deploy).

## Next steps
- Sau deploy beta: chạy manual verification matrix 2 role — admin vẫn full access, content-editor chỉ thấy `/admin/questions`, `/admin/me` trả đúng `role`.
- Onboarding content editor: thêm Clerk user ID vào `CONTENT_EDITOR_USER_IDS` trên Render/VPS + restart API (cache env tới restart, đã documented).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
