---
phase: 1
title: "Trỏ env dev sang cụm dev"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Trỏ env dev sang cụm dev

## Overview
Đổi `MONGODB_URI` trong các file `.env` local để dev trỏ vào cụm dev riêng
(`cluster0.krt7zvl.mongodb.net`), tách khỏi cụm prod (`cluster0.dgl4ceu`).

## Requirements
- Functional: API dev connect vào cụm dev, không còn chạm prod.
- Non-functional: Không commit secret; không đổi env production (Render/VPS).

## Architecture
`ConfigModule.forRoot({ envFilePath: [apps/api/.env, root/.env] })` — file đầu thắng.
`apps/api/src/config/database-config.ts` đọc `process.env.MONGODB_URI`. Chỉ cần đổi
giá trị trong 2 file `.env` local; không đụng code.

## Related Code Files
- Modify: `apps/api/.env` — đổi `MONGODB_URI` sang cụm dev.
- Modify: `.env` (root) — đổi `MONGODB_URI` sang cụm dev (dùng cho importer/CLI).
- Modify: `apps/api/.env.example` — cập nhật comment convention dev DB (không ghi credential thật).

> Giá trị URI dev thật (kèm password) đặt trực tiếp vào `.env`. KHÔNG ghi vào plan
> hay `.env.example` vì các file đó được git track. Dạng:
> `mongodb+srv://<user>:<pass>@cluster0.krt7zvl.mongodb.net/?appName=Cluster0`

## Implementation Steps
1. Backup 2 file hiện tại: `cp apps/api/.env apps/api/.env.bak && cp .env .env.bak`
   (file `.bak` đã nằm trong `.env*` gitignore).
2. Trong `apps/api/.env`: đổi dòng `MONGODB_URI=...dgl4ceu...` sang URI cụm dev `krt7zvl`.
3. Trong root `.env`: đổi `MONGODB_URI` tương tự (importer/CLI dùng file này).
4. Giữ nguyên `MONGODB_DB_NAME=ielts_writing_ai_grader`.
5. Trong `apps/api/.env.example`: thêm/điều chỉnh comment nêu rõ "dev phải dùng cụm
   Atlas dev riêng, KHÔNG trỏ prod"; giữ placeholder, không có credential thật.
6. Xác nhận `git status` không hiện `.env` nào là staged/tracked.

## Success Criteria
- [ ] `grep MONGODB_URI apps/api/.env .env` chỉ thấy host `krt7zvl` (không còn `dgl4ceu`).
- [ ] `.env.example` mô tả convention dev DB, không lộ credential.
- [ ] `git status --porcelain` không có file `.env` (chỉ `.env.example` nếu sửa).

## Risk Assessment
- **Rủi ro:** Trỏ nhầm lại prod. *Signal:* host trong `.env` là `dgl4ceu`. *Response:*
  grep kiểm tra sau khi sửa (bước Success Criteria).
- **Rủi ro:** Vô tình commit `.env`. *Signal:* `git status` liệt kê `.env`. *Response:*
  `.env*` đã gitignore; kiểm tra `git status` trước khi commit bất cứ gì.
- **Giả định:** Prod đọc env từ runtime, không từ file local. Đã xác minh qua
  `render.yaml` (`sync:false`) + `Dockerfile` (xóa `.env*`). Nếu sai (một môi trường
  nào đó thực sự đọc file `.env` đã commit) → dừng và replan.
