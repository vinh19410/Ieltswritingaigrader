---
title: "Tách MongoDB dev khỏi prod + seed dummy data từ dump prod"
status: completed
created: 2026-08-07
branch: develop
scope: project
tags: [env, mongodb, dev-environment, seed]
issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/138
---

# Tách MongoDB dev khỏi prod + seed dummy data

## Vấn đề (đã xác minh)

Cả `apps/api/.env` và root `.env` hiện đang trỏ `MONGODB_URI` vào **cụm PROD**
(`...@cluster0.dgl4ceu.mongodb.net`). NestJS `ConfigModule.forRoot` load env theo
`envFilePath: [apps/api/.env, root/.env]` và `databaseConfig` đọc thẳng
`process.env.MONGODB_URI`. Hệ quả: chạy API dev local là đọc/ghi trực tiếp vào DB
production — mọi thao tác grading/test/seed local đều tác động dữ liệu thật.

Production **không** đọc file `.env` local: Render inject env qua dashboard
(`render.yaml` khai báo `MONGODB_URI sync:false`), VPS dùng `env_file` trên server,
và `apps/api/Dockerfile` xóa toàn bộ `.env*` khi build. Vì vậy chỉ cần sửa file
`.env` local là đủ để cô lập dev, prod không bị ảnh hưởng.

## Outcome mong muốn

- Dev local trỏ vào **cụm dev riêng** (`cluster0.krt7zvl.mongodb.net`), tách hoàn
  toàn khỏi prod. Sửa dữ liệu ở dev không bao giờ chạm prod.
- Cụm dev được seed **full dữ liệu từ dump prod hiện có** (`dump/ielts_writing_ai_grader`)
  để dev có data giống prod về hình dạng và khối lượng.
- Có tài liệu + guardrail để lập trình viên không vô tình trỏ lại prod.

## Quyết định đã chốt (từ người dùng)

1. **Cơ chế:** Trỏ lại `.env` local sang cụm dev (KISS) — không thêm chọn file theo
   `NODE_ENV`. Prod đã cô lập sẵn (cụm riêng + env runtime).
2. **Dummy data:** `mongorestore` **full dump nguyên trạng**, không ẩn danh PII.
   Người dùng chấp nhận copy dữ liệu thật sang cụm dev.
3. **Phạm vi:** Chỉ tách **MongoDB** lần này. Các service khác (SePay/Resend/R2/Redis)
   trong `.env` dev vẫn giữ nguyên — ghi chú rủi ro để xử lý sau.

## Non-goals

- Không đổi cơ chế load env sang `NODE_ENV`-based.
- Không ẩn danh / scrub PII trong lần seed này.
- Không tách SePay/Resend/R2/Redis khỏi prod trong plan này.
- Không đổi cấu hình env của production (Render/VPS) — chỉ đụng file local.

## Ràng buộc

- `plans/` được git track → **không** ghi secret thật (mật khẩu DB, token) vào file plan.
  Giá trị URI dev thật chỉ đặt trong `.env` (đã gitignore bởi `.env*`).
- Không commit bất kỳ `.env` nào chứa credential.
- Backup trước khi restore (dev cluster có thể đã có data cũ).

## Phases

| # | Phase | Priority | Trạng thái | Phụ thuộc |
|---|-------|----------|-----------|-----------|
| 1 | [Trỏ env dev sang cụm dev](./phase-01-repoint-dev-env.md) | P1 | completed | - |
| 2 | [Seed dev DB từ dump prod](./phase-02-seed-dev-db.md) | P1 | completed | 1 |
| 3 | [Docs + guardrail + verify](./phase-03-docs-guardrails.md) | P2 | completed | 1,2 |

## Acceptance criteria

- [x] `apps/api/.env` và root `.env` trỏ `MONGODB_URI` vào cụm dev `krt7zvl`.
- [x] `apps/api/.env.example` phản ánh convention "dev dùng cụm dev riêng".
- [x] Cụm dev chứa đủ các collection từ dump prod, số document khớp dump.
- [x] API dev khởi động, `/health` ok, đọc dữ liệu từ cụm dev (không phải prod).
- [x] README/docs ghi rõ cách cấu hình dev DB + cảnh báo không trỏ prod.
- [x] Không secret nào bị commit.

## Ship

Issue #138 closed 2026-08-10. Bundled vào release v0.0.36 qua PR #175 (merge `9841aa2a`).

## Open questions (đã giải quyết)

- Cụm dev `krt7zvl` **riêng, chỉ dành cho dev** (không dùng chung). → Seed full dump
  prod nguyên trạng (kể cả PII) là chấp nhận được vì dữ liệu không rò rỉ sang môi
  trường dùng chung.
- Seed **one-off** — không cần lịch refresh định kỳ dev DB từ prod dump mới.
