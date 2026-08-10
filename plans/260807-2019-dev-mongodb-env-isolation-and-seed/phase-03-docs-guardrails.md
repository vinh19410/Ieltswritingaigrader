---
phase: 3
title: "Docs + guardrail + verify"
status: completed
priority: P2
effort: "30m"
dependencies: [1, 2]
---

# Phase 3: Docs + guardrail + verify

## Overview
Ghi tài liệu cách cấu hình dev DB, cảnh báo không trỏ prod, và verify end-to-end
API dev chạy trên cụm dev.

## Requirements
- Functional: README/docs mô tả rõ convention dev DB tách prod.
- Non-functional: Không lộ credential trong docs (docs được git track).

## Architecture
Cập nhật docs hiện có thay vì tạo mới. README mục "Requirements"/"Run" đã nói tới
MongoDB local; bổ sung note về cụm dev Atlas. `docs/deployment-guide.md` giữ chuẩn
prod dùng env runtime.

## Related Code Files
- Modify: `README.md` — thêm note: dev dùng cụm Atlas dev riêng qua `.env`; prod
  inject env runtime; tuyệt đối không trỏ `.env` local vào prod.
- Modify (nếu phù hợp): `docs/deployment-guide.md` hoặc `docs/system-architecture.md`
  — ghi rõ ranh giới env dev vs prod.
- Không sửa code.

## Implementation Steps
1. Thêm đoạn ngắn vào README: nguồn env dev (`apps/api/.env`, root `.env`), yêu cầu
   trỏ cụm dev, và cách seed từ `dump/` (tham chiếu Phase 2, không ghi URI thật).
2. Ghi chú rủi ro còn tồn (chốt phạm vi DB-only): SePay/Resend/R2/Redis trong `.env`
   dev vẫn dùng token prod → cân nhắc tách sau (link tới Open Questions của plan).
3. Verify end-to-end:
   - `pnpm run dev` (hoặc chỉ API) → log `MongoDB connected`.
   - Gọi `GET /health` và một endpoint đọc dữ liệu (vd `GET /writing-questions`).
   - `mongosh "$DEV_URI"` xác nhận app đang đọc cụm dev (đối chiếu appName/host).
4. Xác nhận không có `.env` nào bị track: `git status --porcelain | grep -E '\.env$'`
   phải rỗng.

## Success Criteria
- [ ] README/docs mô tả convention dev DB + cảnh báo prod, không lộ credential.
- [ ] API dev khởi động, `/health` ok, đọc dữ liệu từ cụm dev.
- [ ] `git status` không có file `.env` bị track.
- [ ] Rủi ro service prod còn lại (SePay/Resend/R2/Redis) được ghi chú để xử lý sau.

## Risk Assessment
- **Rủi ro:** Docs vô tình chứa credential. *Signal:* grep host/pass trong diff docs.
  *Response:* chỉ dùng placeholder; review diff trước commit.
- **Giả định:** endpoint đọc dữ liệu phản ánh đúng cụm đang kết nối. Nếu nghi ngờ →
  đối chiếu trực tiếp qua `mongosh` trên cụm dev.
