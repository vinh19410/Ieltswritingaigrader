---
title: "CI không còn đỏ vì contracts bị build lại giữa lúc typecheck"
description: "Script do Turbo chạy không tự build gói dùng chung; lệnh deploy web gọi ngoài Turbo build phụ thuộc trước bằng bộ lọc của pnpm."
status: completed
priority: P2
effort: "1h"
tags: [ci, build, bugfix]
created: 2026-12-29
issue: 359
---

# CI không còn đỏ vì contracts bị build lại giữa lúc typecheck

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/359 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã tái hiện)

`apps/web` `build` (`apps/web/package.json:10`) tự chạy `pnpm --filter @writebuddy/contracts build`. Turbo đã build `contracts` qua `^build` rồi, nên đây là lần ghi thứ hai, chạy song song với typecheck của `api-worker`. `tsc` mở file để ghi thì file rỗng trước, nội dung vào sau.

Phép thử: giữ tiến trình ghi đứng lại đúng lúc `admin-writing-questions-contracts.d.ts` vừa bị cắt rỗng, rồi typecheck một file import `adminWritingQuestionCreateSchema`.

| Thời điểm | Kết quả typecheck |
| --- | --- |
| Trước khi build lại | đạt |
| Trong lúc build lại | `TS2305: Module '"@writebuddy/contracts"' has no exported member 'adminWritingQuestionCreateSchema'` |
| Sau khi build lại | đạt |

Lỗi giống hệt [run 52470193337](https://github.com/vinh19410/Ieltswritingaigrader/actions/runs/52470193337), lần chạy 1. Chạy đua tự nhiên trên máy này (2 lượt typecheck, 4 lần build lại) không ra lỗi, vì cửa sổ ghi rất ngắn.

`apps/api` `test` (`apps/api/package.json:20`) tự build cả `contracts` và `domain`, chạy song song với test của `web` và `api-worker`. Cùng cơ chế, chưa thấy lỗi trong log.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Bỏ bước build gói khác khỏi `build` của `apps/web` và `test` của `apps/api` | Turbo đã khai báo `dependsOn: ["^build"]` cho cả hai (`turbo.json`) |
| Lệnh gọi ngoài Turbo đổi sang `pnpm --filter @writebuddy/web... build` | Hậu tố `...` build các gói phụ thuộc trước, theo thứ tự. Không đi qua cache và bộ lọc biến môi trường của Turbo, nên bản deploy vẫn luôn được build thật |
| Không dùng `turbo run build --filter=@writebuddy/web` cho deploy | Turbo có thể phát lại bản web từ cache mà không chạy chốt `check-web-auth-backend.mjs` |
| Giữ nguyên `test:grading` của `apps/api` | Không phải task của Turbo, chỉ chạy tay một mình |
| Có test canh quy tắc | Lỗi chỉ hiện thỉnh thoảng, nên người thêm lại bước này sẽ không thấy ngay |

## Lệnh build web gọi ngoài Turbo

| Nơi gọi | Xử lý |
| --- | --- |
| `package.json` `deploy:web` | Đổi bộ lọc |
| `scripts/deploy-web-staging.mjs` | Đổi bộ lọc |
| `scripts/deploy-web-production.mjs` | Đổi bộ lọc |
| `docs/cloudflare-migration-maintenance-runbook.md` mục 5.3 bước 6, bảng chốt chặn | Đổi bộ lọc |
| `apps/api/Dockerfile`, `render.yaml` | Không đổi: đã tự build đủ, không gọi `test` hay web |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Một nơi build gói dùng chung](./phase-01-single-shared-build.md) | Completed |

## Success Criteria

- [x] Không script nào do Turbo chạy còn gọi build của gói khác; có test canh, và test đỏ trước khi sửa.
- [x] `turbo run build typecheck test` chỉ build `contracts` và `domain` một lần mỗi gói.
- [x] Ba lệnh deploy web build `contracts` trước web, kể cả khi chưa có bản build nào của `contracts`.
- [x] Chốt `check-web-auth-backend.mjs` vẫn chạy trước `vite build`, và chạy đầu tiên trong `deploy:web`.
- [ ] CI của PR xanh; `Deploy staging` xanh sau khi merge.

## Rủi ro

| Rủi ro | Xử lý |
| --- | --- |
| Cloudflare có thể tự build web từ `main`: commit `2e7be4c` có check `Workers Builds: write-buddy` đạt ngày 18/12/2026. Các lần merge sau không đổi web nên không biết còn nối Git hay không. Nếu lệnh build ở đó chỉ build web, lần merge `develop` → `main` sẽ build lỗi và web cũ (Clerk) vẫn chạy cạnh API mới | Không chặn merge vào `develop`. Runbook 5.1 và 5.3 nêu phải ngắt kết nối hoặc đổi lệnh thành `pnpm --filter @writebuddy/web... build`. Chủ repo xem trên dashboard |
| `pnpm --filter @writebuddy/api test` hoặc `pnpm --filter @writebuddy/web build` trên bản clone mới sẽ lỗi vì chưa có `contracts`. Trên máy đã build trước đó, hai lệnh này lặng lẽ dùng `contracts` cũ | README và `docs/code-standards.md` nêu lệnh đúng khi chạy một gói |

## Rollback

Revert commit. Không có thay đổi dữ liệu hay cấu hình.

## Non-goals

- Đổi cấu trúc `turbo.json`, workflow CI, hoặc cách deploy API.
- Xóa `deploy:web` (đã có trong roadmap). Tài liệu nói sai đích của lệnh này nên được sửa: lệnh đưa web lên Worker production `write-buddy`.

## Red Team Review

Hai người phản biện độc lập, 29/12/2026. 7 phát hiện, 6 khác nhau. Nhận cả 6. Cả hai kết luận cách sửa code là đúng.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| High | Cloudflare từng tự build web từ `main` ngày 18/12/2026; plan nói ngược lại | Rủi ro, Task 1.4 |
| Medium | `deploy:web` nhắm Worker production, không phải Pages project như tài liệu nói | Task 1.4 |
| Medium | Đếm task `contracts:build` ra 1 cả trên code lỗi, vì lần ghi thừa nằm trong `web:build` | Task 1.3 đếm lệnh `tsc` |
| Medium | Test canh bỏ lọt `cd`, `tsc -b`, `npm --prefix`, `prebuild` | Task 1.1 dùng luật chặt hơn |
| Medium | Máy đã build trước đó dùng `contracts` cũ mà không báo | Rủi ro, Task 1.4 |
| Medium | Lệnh `git grep` không bắt được dạng mảng trong script deploy | Task 1.4 |

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng (Light, Fact Checker): claim sai duy nhất là "không có check nào của Cloudflare", đã sửa. Failed: 0 sau khi sửa.
- Đã thử trên bản clone sạch, với script web đã bỏ bước build thừa: `pnpm --filter @writebuddy/web... build` build `contracts` trước web và thoát 0; `pnpm --filter @writebuddy/web build` dừng với lỗi `Failed to resolve entry for package "@writebuddy/contracts"`.
- Cố vấn `kongming`: GO cho `develop`; CONDITIONAL cho `main`, cần xem cấu hình build trên Cloudflare.
- Câu hỏi cho người dùng: không có câu nào chặn việc triển khai.

### Session 2 — 29/12/2026 (review diff)
- `turbo run build typecheck test`: 22/22 task đạt; log có đúng 3 lần `tsc` build (`contracts`, `domain`, `db-d1`). Test release guard: 99/99; trước khi sửa, 16 test lỗi vì đúng các lệnh thừa hoặc thiếu `...`.
- Review độc lập: 0 Critical, 1 Important (lệnh `wrangler deploy` ở runbook 5.3 bước 6 dựa vào file đã xóa: thêm cảnh báo, theo dõi ở #360), 2 Minor (tài liệu, đã sửa). Không có lỗi trong code.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-single-shared-build.md`
- Decision deltas checked: 6 · Unresolved contradictions: 0
