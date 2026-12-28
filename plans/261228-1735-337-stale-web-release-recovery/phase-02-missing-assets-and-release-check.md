---
phase: 2
title: "404 cho tệp thiếu và chờ bản mới ổn định"
status: completed
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: 404 cho tệp thiếu và chờ bản mới ổn định

## Goal
Tệp không tồn tại trong `/assets` trả 404, mọi route vẫn trả 200, và test Staging chờ bản mới trả lời ổn định.

## Files to Create / Modify
- Create: `apps/web/public/_redirects`, `apps/web/test/spa-redirects.test.ts`, `scripts/check-web-release.mjs`, `scripts/test/check-web-release.test.mjs`
- Modify: `apps/web/vite.config.ts`, `apps/web/cloudflare.config.ts`, `scripts/deploy-web-staging.mjs`, `scripts/deploy-web-production.mjs`, `scripts/test/deploy-web-staging.test.mjs`, `scripts/test/release-pipeline.test.mjs`, `.github/workflows/deploy-staging.yml`, `docs/deployment-guide.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `deploy/maintenance/README.md`

## Tasks & Steps

### Task 2.1 — Định tuyến
- Goal: `notFoundHandling: '404-page'` cho cả Staging và Production.
- Steps:
  1. Test đỏ: mỗi `fullPaths` trong `routeTree.gen.ts` (trừ `/`) khớp một luật `/<route> / 200`; không luật nào khớp `/`, `/assets/x.js`, `/build-info.json`, `/fonts/x`, `/favicon.svg`.
  2. Viết `_redirects`; plugin Vite phát `404.html` là bản sao `index.html` đã build. Không tạo tệp trong `public/assets/`: `.gitignore` bỏ qua `assets/`, nên CI sẽ không có tệp đó.
  3. Đổi config; đổi chốt chặn trong `assertStagingWorkerConfig`; hai script deploy từ chối bản build thiếu `404.html` hoặc `_redirects`.
- Verify: `cd apps/web && node --import tsx --test test/spa-redirects.test.ts` exits 0; `node --test "scripts/test/*.test.mjs"` exits 0; bản build trong `wrangler dev`: route 200, `/assets/nope.js` 404.

### Task 2.2 — Kiểm tra bản đã lên
- Goal: một module dùng chung cho Staging (5 lần đúng liên tiếp) và Production.
- Target files: `scripts/check-web-release.mjs` (`checkWebRelease`, `waitForWebRelease`).
- Steps: mỗi lần kiểm tra commit trong `build-info.json`; `/`, `/sign-in` và `/shared/<x>` trả 200 HTML và nêu đúng tệp chính của `dist/index.html` vừa build; tệp đó trả JavaScript; `/assets/<bịa>.js` trả 404. Dùng `redirect: manual`, `no-store`. Sai một lần thì đếm lại từ 0. Hết 2 phút thì lỗi và nêu lý do cuối.
- Verify: `node --test scripts/test/check-web-release.test.mjs` exits 0.

### Task 2.3 — Workflow và tài liệu
- Steps: bước "Check the web app" gọi script; cập nhật thứ tự trong `release-pipeline.test.mjs`; ghi quy tắc `_redirects` và cách kiểm tra vào `docs/deployment-guide.md`.
- Verify: `pnpm run test:deploy-workflow` exits 0.

## Rollback
Chạy lại Deploy production với tag trước. Mỗi workflow dùng script của chính commit được phát hành, nên bản cũ không bị kiểm tra theo quy tắc 404 mới.

## Risk
Nếu Cloudflare không áp dụng `_redirects` như bộ mô phỏng, mọi route sẽ trả 404 dù app vẫn hiện. Task 2.2 bắt được và chặn gắn tag.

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
