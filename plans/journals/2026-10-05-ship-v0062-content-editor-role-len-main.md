---
title: "Ship v0.0.62: content-editor role len main"
date: 2026-10-05
summary: "Promote content-editor role (PR #266) from develop to main as v0.0.62: 1564/1564 tests green, 0 critical review findings, 4 informational follow-ups and prod verify pending"
---

# Ship v0.0.62: content-editor role len main

# Ship v0.0.62: content-editor role lên main

**Date**: 2026-10-05 14:15
**Severity**: Low (ship sạch; còn verify prod + 4 informational follow-ups)
**Component**: Admin RBAC — role `content-editor` (apps/api auth guard + web admin console)
**Status**: Resolved (đã merge main; prod verify còn treo)

## What Happened

Promote feature `content-editor role` từ `develop` lên `main`, release **v0.0.62**. Feature landed qua PR #266 (issue #265, plan `plans/261005-0606-content-editor-role/`). Thay đổi chính:

- Thêm admin role thứ hai `content-editor`, drive bằng env CSV `CONTENT_EDITOR_USER_IDS` — **fail-closed** khi env rỗng/lỗi, cache lúc startup, đổi danh sách phải restart API.
- `AdminGuard` thành role-aware qua metadata decorator `@RequireAdminRoles(...)` (`apps/api/src/auth/require-admin-roles.decorator.ts`), mặc định `['admin']` nên mọi controller cũ giữ nguyên behavior.
- `GET /admin/me` trả thêm `role`; web admin console gate theo role — content-editor chỉ thấy và thao tác trên `/admin/questions`.
- Bump version 0.0.61 → 0.0.62 trong root package.json. `origin/main` merged vào `develop` sạch trước khi ship.

Ship evidence: `pnpm test:ci` xanh **1564/1564** (api 1167, web 268, contracts 129) — turbo chạy test + deploy-workflow validation + build/typecheck, 0 TS errors. Pre-landing review: **0 critical / 4 informational**.

## The Brutal Truth

Ship xanh thì nhẹ người, nhưng 4 findings informational là nợ thật, không phải "nice to have" để gác lại quên luôn:

1. `resolveAdminRole` phía web **fail-open-to-admin** khi parse lỗi — display-only, chấp nhận làm trade-off với deploy-skew (API cũ chưa trả `role`), nhưng ai tái sử dụng hàm này cho authorization sau này sẽ tạo lỗ hổng. Comment đã ghi, nhưng comment không chặn ai cả.
2. `adminMeResponseSchema` bắt buộc `role` nhưng client chưa có runtime parser — contract chặt hơn code thực dụng.
3. Grant cấp class cho content-editor kéo theo các endpoint **tốn tiền** (remove-watermark, upload-image, crawl) — đúng requirement section-level, nhưng nghĩa là role này có chi phí vận hành; đừng cấp bừa userId.
4. Thiếu e2e HTTP-level case cho 403 — guard được test ở unit level, chưa chứng minh trên wire.

## Technical Details

- Env CSV thay vì Clerk `publicMetadata`: KISS, nhất quán pattern `ADMIN_USER_IDS` sẵn có, không đụng auth provider config. Restart semantics chấp nhận được vì danh sách admin đổi hiếm.
- Role source of truth: `adminRoleSchema` trong `packages/contracts/src/feedback-contracts.ts` — api + web import chung, không duplicate string literal.
- User nằm trong cả 2 list → `admin` thắng (precedence khi union).
- Authorization ở cấp section (controller class), không phải action-level — theo đúng requirement issue #265.
- Code tham chiếu: `apps/api/src/auth/admin.guard.ts`, `apps/api/src/auth/require-admin-roles.decorator.ts`, `apps/api/src/admin/admin.controller.ts`, `apps/api/src/admin/admin-writing-questions.controller.ts`.

## What We Tried

Không có vòng fix-loop lần này — review pre-landing bắt đủ 4 informational trước khi merge, không phải dính lỗi sau. Điểm đáng ghi: 2 decision khó nhất (env CSV vs Clerk publicMetadata; section-level vs action-level) được chốt **trước** khi code, nên không phải đập đi xây lại.

## Root Cause Analysis

Không có incident để phân tích. Phần "vì sao" đáng record: (1) env CSV vì yêu cầu thật chỉ là danh sách user tĩnh, hot-reload là YAGNI; (2) section-level authz vì business chỉ cần che section console, action-level là over-engineering lúc này. Thêm role mà không phải sửa từng controller là nhờ default `['admin']` trong decorator — thiết kế đúng ngay từ đầu tiết kiệm được cả đợt chạm code.

## Lessons Learned

- Fail-closed + cache-at-startup cho danh sách quyền từ env là pattern rẻ và an toàn; đừng phức tạp hoá bằng hot-reload khi không có yêu cầu.
- Metadata decorator với default role chặn sàn (`['admin']`) giúp mở rộng RBAC không phải sửa mọi controller.
- Fail-open chỉ chấp nhận được khi thật sự display-only — phải comment rõ và coi nó là follow-up, không phải "để vậy tạm".
- Contract schema chặt trước, client parser sau: ổn, nhưng bắt buộc nằm trong backlog có chủ.

## Next Steps

- [ ] Verify content-editor trên prod: set `CONTENT_EDITOR_USER_IDS`, restart API, test tay 2 role — content-editor chỉ thấy `/admin/questions`, gọi `/admin/feedback` phải 403. Owner: Vinh. Trước release kế tiếp.
- [ ] Optional: integration test content-editor → `/admin/feedback` expect 403 (từ review, chưa làm).
- [ ] (Backlog) runtime parser client cho `adminMeResponseSchema.role`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
