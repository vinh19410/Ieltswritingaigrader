---
title: "Official Release v0.0.70: Promote cửa sổ develop → main"
date: 2026-11-12
summary: "Promotion `develop` → `main` cho v0.0.70: 4 feature #281/#283/#284/#285, E2E suite `full-test.spec.ts`, hygiene AGENTS.md/.gitignore; verify 1608/1608 unit + turbo 8/8; merge `origin/main` vào `develop` qua `9f7a989` (tree không đổi) và bump workspace 0.0.69 → 0.0.70."
---

# Official Release v0.0.70: Promote `develop` → `main`

- **Date:** 2026-11-12
- **Window:** v0.0.65 (merge PR #280, `f6fdc37`) → v0.0.70
- **Merge commit:** `9f7a989` (`origin/main` → `develop`)

## Điều gì đã xảy ra
Ship chính thức v0.0.70 bằng PR promotion `develop` → `main`; merge vào `main` kích hoạt `.github/workflows/deploy-api.yml` deploy production VPS. Cửa sổ promotion chứa:

- **#281** — grading defaults + pricing `gpt-6-luna` (PR #282)
- **#283** — log token usage trong `FileExtractionService` (PR #286)
- **#284** — trim `OPENAI_API_KEY` / normalize `OPENAI_BASE_URL` rỗng fail-closed (PR #288)
- **#285** — `GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000` (PR #287)
- E2E suite mới `tests/e2e/full-test.spec.ts` + mock routes; docs mascot Mèo Cam (`docs/mascot-guide.md`); rewrite `AGENTS.md` + `.gitignore` ignore `.agentkit/`, `.omp/` (commit `f432bc0`).

## Verify trước ship
- `pnpm test:ci` xanh: node:test workspace unit — **api 1205/1205, web 274/274, contracts 129/129 (tổng 1608, 0 fail)**.
- `test:deploy-workflow` pass; turbo build/typecheck **8/8**.

## Merge `origin/main` vào `develop` — và cái bẫy ancestor
Merge-base phát hiện `origin/main` **không phải ancestor** của `develop`: GitHub không đẩy merge commit promote (#280) ngược lại `develop`, nên sau mỗi release nhánh tích hợp luôn "tách lịch sử" so với `main`. Đây là điều khiến lần đầu check ancestor fail bất ngờ — không phải repo hỏng, mà là flow GitHub mặc định. Resolve bằng merge ort không xung đột → `9f7a989`; chứng minh merge không mang nội dung bằng `git diff HEAD^1 HEAD` trống (tree không đổi) trước khi tiếp tục.

Version bump workspace `0.0.69 → 0.0.70` trong root `package.json`; chỉ root giữ version (apps/api đứng ở 0.0.41, contracts 0.0.1 — không maintained, đừng nhầm khi đọc log build).

## Bài học
1. Sau mỗi promote, `develop` mất ancestor relationship với `main` cho tới khi được merge ngược — coi bước "merge `origin/main` vào `develop` + `git diff HEAD^1 HEAD` trống" là bước bắt buộc của quy trình release, không phải bước phòng hờ.
2. Test runner là `node:test` (spec reporter): tổng kết là `ℹ pass N`, không có vitest `Test Files` — đừng tìm nhịp output sai khi soát log CI.

## Next steps
Theo dõi lần chạy đầu của `deploy-api.yml` trên `main` sau merge PR promotion; xác nhận health check production VPS trước khi đóng release. Lần chạy đầu #107 fail trước khi job start vì billing GitHub-hosted; đã chuyển workflow sang `[self-hosted, Linux, X64]` (PR #290). Lần chạy #108 trên self-hosted **fail ở `Log in to Docker Hub` vì máy runner chưa có Docker** (`pnpm run test:ci` full suite đã pass trên runner) — production chưa nhận v0.0.70; cần cài Docker Engine + buildx trên máy runner, `usermod -aG docker <runner-user>`, restart runner service (`svc.sh stop`/`start`; `appleboy/ssh-action` ở `deploy_production` là container action nên cũng cần Docker), rồi `gh run rerun 43153164885 --failed`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.

