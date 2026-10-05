# Pre-landing review: develop → main (content-editor role, PR #266)

Scope: 33 files, +1092/-61. Focus: auth/role boundary (`AdminGuard`, `CONTENT_EDITOR_USER_IDS`, `@RequireAdminRoles`), `/admin/me`, web role gating.

## Pass 1 — Critical: NONE

Verified attack paths (all blocked):

1. Content-editor → `/admin/feedback|users|usage-stats`: guard resolves `content-editor`, không có metadata trên các handler đó → default `['admin']` → 403. Evidence: `apps/api/src/auth/admin.guard.ts:61-69`, `apps/api/src/admin/admin.controller.ts:57-137` (no metadata), `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts:7-31` (no metadata); wiring tests assert metadata absence.
2. Fail-closed khi env unset/rỗng/whitespace: `apps/api/src/auth/admin-user-ids.ts:5-16`, `apps/api/src/auth/admin.guard.ts:40-59`.
3. Env parsing: trim + filter-empty + dedupe; so khớp case-sensitive đúng với Clerk ID (sai case → fail closed).
4. `/admin/me` chỉ trả `{ok, role}` cho caller đã qua AuthGuard+AdminGuard; 403 message đồng nhất, không PII/enumeration — `apps/api/src/admin/admin.controller.ts:48-55`.
5. `userId` đến từ Clerk JWT verify server-side — `apps/api/src/auth/auth.guard.ts:30-38`; client không thể tự khai role.
6. Web gating chỉ là display; API enforce từng request. Default fail-open `resolveAdminRole` chỉ "nâng quyền" UI cho caller mà API (cũ) đã coi là admin — không có đường elevation thật.
7. Không race mới: allowlist parse 1 lần lúc boot (documented restart); `request.adminRole` per-request; query cache web keyed theo `userId` (`apps/web/src/app/components/admin-gate.tsx:15-17`); render-block trước redirect (`admin-gate.tsx:57-59`) chặn section bị cấm mount/gọi API.
8. Metadata key single-source + wiring test chặn drift decorator/guard (`require-admin-roles.decorator.ts:6-8`).

## Pass 2 — Informational (4)

1. `apps/web/src/app/admin-nav.ts:43-44` — `resolveAdminRole` fail-open về `admin` cho role thiếu/lạ; trade-off deploy-skew có chủ đích, chỉ ảnh hưởng hiển thị. Đi kèm: `api-client.ts:652-660` không validate → kiểu `AdminMeResponse.role` nói dối runtime trong skew window.
2. `packages/contracts/src/feedback-contracts.ts:104-108` — schema giờ bắt buộc `role` (breaking) nhưng không consumer runtime nào `.parse()`; nếu sau này có client parse thì API cũ sẽ khóa admin.
3. `apps/api/src/admin/admin-writing-questions.controller.ts:74` — grant class-level cho content-editor bao gồm cả endpoint tốn chi phí (`remove-watermark` OpenAI image, `upload-image` R2, `crawl` ghi prod DB); đúng scope tài liệu, nhưng nếu siết sau này cần metadata handler-level.
4. Test gap: chưa có e2e HTTP-level cho content-editor 403 tại `/admin/feedback` (hiện là unit guard + metadata wiring).

Minor: `admin-user-ids.ts:18-24` hai wrapper giống hệt nhau (nominal only) — vô hại.

Docs (`README`, `deployment-guide`, `runbook`, `system-architecture`, `.env.example`) khớp implementation, gồm restart semantics.

Recommendation: merge được; các mục informational không block.
