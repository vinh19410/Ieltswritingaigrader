---
phase: 1
title: "Ẩn Bảng xếp hạng sau flag"
status: completed
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Ẩn Bảng xếp hạng sau flag

## Goal

Web chỉ hiện Bảng xếp hạng khi được build với `VITE_LEADERBOARD_ENABLED=true`.

## Task 1.1 — Test đỏ trước

- Goal: có test mô tả hành vi khi tắt và khi bật.
- Target files: tạo `apps/web/test/leaderboard-flag.test.tsx`; sửa `scripts/test/release-pipeline.test.mjs`.
- Steps:
  1. Node không có biến build của Vite, nên dùng loader hook như `sign-up-return-url.test.tsx` để thay biểu thức đọc biến bằng một biến toàn cục đổi được giữa các test.
  2. Test sidebar: tắt thì không có nhãn Bảng xếp hạng và các mục khác vẫn còn; bật thì có.
  3. Test route `/leaderboard`: tắt (không đặt, `"false"`) thì router tới `/questions`; `"true"` thì ở lại.
  4. Test cả hai workflow deploy có `VITE_LEADERBOARD_ENABLED: ${{ vars.VITE_LEADERBOARD_ENABLED }}`.
- Success criteria: test hỏng vì hành vi chưa có, không phải vì lỗi cú pháp.
- Verify: `cd apps/web && node --import tsx --test test/leaderboard-flag.test.tsx` thoát khác 0 ở các test "tắt". Test qua hết ở bước này là sai.

## Task 1.2 — Flag, sidebar và route

- Goal: test của 1.1 xanh.
- Target files: tạo `apps/web/src/app/leaderboard-flag.ts` (`isLeaderboardEnabled()`); sửa `apps/web/src/app/components/app-sidebar-menu.tsx` (`AppSidebarMenu`), `apps/web/src/routes/_app/leaderboard.tsx` (`Route`).
- Steps:
  1. `isLeaderboardEnabled()` trả về `true` chỉ khi `VITE_LEADERBOARD_ENABLED` đúng bằng `"true"`.
  2. Sidebar bỏ mục `leaderboard` khi hàm trả về `false`.
  3. Route thêm `beforeLoad`: khi tắt thì `throw redirect({ to: "/questions", replace: true })`.
- Success criteria: không đổi `_redirects`, `auth-return-url.ts` hay API.
- Verify: lệnh của 1.1 thoát 0; `pnpm --filter @writebuddy/web test` và `pnpm --filter @writebuddy/web typecheck` thoát 0.

## Task 1.3 — Workflow, mẫu env, e2e và tài liệu

- Goal: biến tới được bước build; người vận hành biết cách bật; e2e chạy được khi flag tắt.
- Target files: `.github/workflows/deploy-staging.yml`, `.github/workflows/deploy-production.yml`, `apps/web/.env.example`, `tests/e2e/ui-redesign-actions.spec.ts`, `tests/e2e/ui-redesign-visual.spec.ts`, `tests/e2e/helpers/ui-redesign-mock-routes.ts`, `docs/deployment-guide.md`, `docs/system-architecture.md`, `docs/project-changelog.md`.
- Steps:
  1. Truyền biến ở bước "Deploy the web app" của hai workflow.
  2. Thêm `VITE_LEADERBOARD_ENABLED=false` kèm chú thích vào `.env.example`.
  3. Hai test e2e và màn hình `page-error` đang mượn `/leaderboard` chuyển sang `/submissions`; ảnh chụp trang bảng xếp hạng chỉ chạy khi có `VITE_LEADERBOARD_ENABLED=true`.
  4. Ghi cách bật vào `deployment-guide.md`, cập nhật mô tả sidebar và changelog.
- Success criteria: không còn test e2e nào phụ thuộc flag mà không nói ra.
- Verify: `pnpm run test:deploy-workflow` thoát 0; `playwright test tests/e2e/ui-redesign-actions.spec.ts` với hai test đã đổi thoát 0 trên dev server không đặt flag.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output, with secrets, tokens and personal
  data redacted and each redaction named,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
