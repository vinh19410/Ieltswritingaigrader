---
phase: 1
title: "Một nơi build gói dùng chung"
status: completed
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Một nơi build gói dùng chung

## Goal
Trong một lượt chạy Turbo, `contracts` và `domain` chỉ được ghi một lần, trước khi có task nào đọc.

## Files to Create / Modify
- Create: `scripts/test/workspace-build-order.test.mjs`
- Modify: `apps/api-worker/README.md`, `apps/web/package.json`, `apps/api/package.json`, `package.json`, `scripts/deploy-web-staging.mjs`, `scripts/deploy-web-production.mjs`, `scripts/test/deploy-web-staging.test.mjs`, `scripts/test/release-pipeline.test.mjs`, `README.md`, `docs/code-standards.md`, `docs/codebase-summary.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `docs/project-roadmap.md`, `docs/project-changelog.md`

## Tasks & Steps

### Task 1.1 — Test đỏ
- Goal: test bắt được bước build thừa và lệnh deploy thiếu phụ thuộc.
- Target files: `scripts/test/workspace-build-order.test.mjs`, `scripts/test/deploy-web-staging.test.mjs`, `scripts/test/release-pipeline.test.mjs`.
- Steps:
  1. Test 1: đọc tên task trong `turbo.json` (bỏ phần trước `#`) và workspace trong `pnpm-workspace.yaml`. Với mỗi task `T`, script `preT`, `T`, `postT` của mọi workspace không được chứa `pnpm`, `npm`, `npx`, `yarn`, `turbo` hoặc `packages/`.
  2. Test 2: `deploy:web` trong `package.json` gốc chứa `pnpm --filter @writebuddy/web... build`.
  3. Trong hai test deploy có sẵn, lệnh build giả chỉ nhận `pnpm --filter @writebuddy/web... build`.
- Success criteria: lỗi vì đúng các script đang sai.
- Verify: `node --test scripts/test/workspace-build-order.test.mjs scripts/test/deploy-web-staging.test.mjs scripts/test/release-pipeline.test.mjs` thoát khác 0. Test 1 nêu tên `@writebuddy/web build` và `@writebuddy/api test`. Đạt hết ở bước này là sai.

### Task 1.2 — Sửa
- Goal: bỏ lần ghi thừa, lệnh gọi ngoài Turbo vẫn build đủ.
- Steps:
  1. `apps/web/package.json` `build`: bỏ `pnpm --filter @writebuddy/contracts build && `, giữ chốt ở đầu.
  2. `apps/api/package.json` `test`: bỏ hai lệnh build ở đầu. Không đổi `test:grading`.
  3. `package.json` `deploy:web`, `scripts/deploy-web-staging.mjs`, `scripts/deploy-web-production.mjs`: `@writebuddy/web` thành `@writebuddy/web...` ở lệnh build.
- Success criteria: chỉ các script này đổi.
- Verify: lệnh ở Task 1.1 thoát 0; `pnpm run test:deploy-workflow` thoát 0.

### Task 1.3 — Kiểm tra lệnh thật
- Goal: biết hai đường build chạy đúng, không chỉ đúng chuỗi lệnh.
- Steps:
  1. Trong một bản clone chưa có bản build nào, dùng script web đã sửa, chạy `pnpm --filter @writebuddy/web... build`. Không chạy `pnpm deploy:web`: lệnh này deploy lên production.
  2. Chạy Turbo cho `build typecheck test` với `--force --ui=stream`, rồi đếm dòng `$ tsc -p tsconfig.json` trong toàn bộ log. Đếm task `contracts:build` không đủ, vì lần ghi thừa nằm bên trong `web:build` và `api:test`.
- Success criteria: bước 1 build `contracts` trước web và thoát 0; bước 2 có đúng 3 dòng (`contracts`, `domain`, `db-d1`).
- Verify: bước 2 thoát 0 và đếm được 3.

### Task 1.4 — Tài liệu
- Goal: người sau biết quy tắc và lệnh đúng.
- Steps:
  1. `docs/code-standards.md`: thêm quy tắc. `README.md`: cách chạy test hoặc build một gói, và việc lệnh trần có thể dùng `contracts` cũ.
  2. Runbook 5.1 mục 3, 5.3 bước 6 và bảng chốt chặn: lệnh build mới, lệnh build cần đặt nếu Cloudflare còn nối Git, và đích thật của `deploy:web`.
  3. `docs/codebase-summary.md`, `docs/project-roadmap.md`: sửa đích của `deploy:web`. Thêm mục changelog.
- Verify: `git grep -nE "@writebuddy/web'?,? '?build" -- package.json scripts README.md docs ':!docs/journals' ':!docs/project-changelog.md'` không in ra lệnh cần chạy nào.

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
