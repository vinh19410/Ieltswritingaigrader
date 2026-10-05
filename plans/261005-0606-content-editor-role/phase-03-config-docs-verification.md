---
title: "Phase 3: Config, docs & verification"
status: todo
---

# Phase 3: Config, docs & verification

## Context Links

- Plan: [plan.md](./plan.md)
- Env mẫu: `.env.example` (đã có `ADMIN_USER_IDS` kèm comment fail-closed)
- Docs gốc dự án: `README.md` (mục Admin console / importer), `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`, `docs/system-architecture.md`

## Overview

- Priority: P1
- Current status: todo
- Cập nhật env example + docs về role mới, chạy full verification (typecheck/test), checklist vận hành khi onboarding content editor.

## Key Insights

- Đây là thay đổi user-visible (quyền truy cập console) + cấu hình deploy → docs impact: minor, bắt buộc cập nhật nơi ghi `ADMIN_USER_IDS`.
- Prod đọc env từ Render (inject runtime, `sync:false`) / VPS `env_file` — thêm var mới phải set ở cả 2 nơi nếu cả 2 môi trường dùng.
- Guard cache env lúc startup → ghi rõ trong docs: thêm/xóa user khỏi list phải restart API.
- Grep `ADMIN_USER_IDS` thời điểm lập plan (red-team #7): `README.md` KHÔNG chứa env var này (chỉ mô tả hành vi console ở :81-83, :158 — vẫn cần sửa đoạn đó sang 2 role); `docs/deployment-guide.md` (:7, :132), `docs/codebase-summary.md` (:51 — "no browser-side allowlist" sẽ sai sau Phase 2, :111), `docs/system-architecture.md`, `docs/project-overview-pdr.md` (FR17 :80), `docs/docker-hub-vps-deploy-runbook.md` (:142). Danh sách dưới là candidates; chốt lại bằng grep lúc thực hiện.

## Requirements

- [ ] `.env.example`: thêm `CONTENT_EDITOR_USER_IDS=` + comment vai trò/fail-closed
- [ ] Docs nơi liệt kê env/admin console được cập nhật (verify từng file lúc thực hiện, chỉ sửa file thực tế có đề cập)
- [ ] Full gate: `pnpm run typecheck`, `pnpm test` workspace xanh
- [ ] Checklist vận hành onboarding content editor (quy trình 4 bước)

## Related Code Files

- Modify (candidates từ grep — verify từng file lúc thực hiện, chỉ sửa file thực tế có đề cập admin env/console):
  - `.env.example`
  - `README.md` — đoạn admin console (:81-83, :158): nêu 2 role + scope
  - `docs/deployment-guide.md` — :7, :132
  - `docs/codebase-summary.md` — :51 (claim "no browser-side allowlist" sai sau Phase 2 — sửa thành browser-side role gate UX), :111
  - `docs/project-overview-pdr.md` — FR17 (:80): cập nhật phạm vi console 2 role
  - `docs/docker-hub-vps-deploy-runbook.md` — :142
  - `docs/system-architecture.md` — nêu role model ở mục auth mô tả `ADMIN_USER_IDS`
- Create: none
- Delete: none

## Implementation Steps

1. Grep `ADMIN_USER_IDS` trong docs + `.env*` samples để tìm mọi surface cần cập nhật.
2. Cập nhật `.env.example` + docs tìm được.
3. Chạy `pnpm run typecheck && pnpm test`.
4. Verification thủ công 2 role trên dev (theo Success Criteria phase 1 + 2).

## Todo List

- [x] `.env.example` thêm `CONTENT_EDITOR_USER_IDS`
- [x] Docs cập nhật: `.env.example`, `README.md` (đoạn console 2 role), `docs/deployment-guide.md` (:7 + env block), `docs/codebase-summary.md` (:51, :111), `docs/project-overview-pdr.md` (FR17), `docs/docker-hub-vps-deploy-runbook.md` (env block), `docs/system-architecture.md` (release note + Admin Ops Layer + `/admin/me` shape + web surface)
- [x] `pnpm run typecheck` xanh (5/5 tasks)
- [x] `pnpm test` xanh (contracts 129 / web 268 / api 1166, 0 fail)
- [ ] Manual verification matrix 2 role (API + web) — cần 2 tài khoản Clerk dev + services chạy; chuyển thành bước xác minh sau deploy (runbook phase 3)

## Success Criteria

- Toàn bộ gate trên xanh; không còn văn bản nào mô tả admin console chỉ có 1 role.
- Runbook vận hành: (1) user tự đăng ký Clerk → (2) lấy Clerk user ID (Clerk Dashboard hoặc `/admin/users`) → (3) thêm vào `CONTENT_EDITOR_USER_IDS` trên Render/VPS → (4) restart API; revoke = bỏ ID khỏi list + restart.

## Risk Assessment

- Quên set env mới ở prod → content-editor không đăng nhập được console (fail-closed, an toàn) → checklist deploy ghi rõ bước thêm env.

## Security Considerations

- Không commit env giá trị thật; `.env.example` chỉ có var rỗng + comment.

## Next Steps

- Merge → deploy → onboarding content editor thật theo runbook.
