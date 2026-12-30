---
title: "Bật/tắt Bảng xếp hạng bằng flag"
description: "Ẩn Bảng xếp hạng trên web khi chưa đủ người dùng; bật lại bằng biến VITE_LEADERBOARD_ENABLED, không cần sửa code."
status: completed
priority: P2
effort: "1h"
tags: [web, feature-flag, leaderboard]
created: 2026-12-30
issue: 366
---

# Bật/tắt Bảng xếp hạng bằng flag

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/366 · Mode: beta (`develop`) · Route: feature · Base: `4357c0e5`

## Kết quả cần có

Khi chưa có nhiều người dùng thật, học viên không thấy Bảng xếp hạng ở đâu trong web. Khi đủ người dùng, chủ sản phẩm bật lại bằng một biến và một lần deploy.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Flag lúc build `VITE_LEADERBOARD_ENABLED`, chỉ `"true"` mới bật | Cùng kiểu với `VITE_GOOGLE_SIGN_IN_ENABLED` và `VITE_PAYWALL_DISABLED`. Biến đặt riêng cho staging và production |
| Mặc định tắt ở mọi môi trường | Người dùng muốn ẩn ngay bây giờ. Quên đặt biến thì vẫn ẩn |
| Người dùng tự bật, không tự bật theo số user | Yêu cầu là "khi có 1 lượng user nhất định thì **tôi** mới bật" |
| Khi tắt, `/leaderboard` chuyển về `/questions` | Link đã lưu và `returnUrl` cũ không đưa người dùng tới trang trống hoặc trang lỗi |
| API `GET /leaderboard`, cache và dữ liệu giữ nguyên | Yêu cầu chỉ nói về việc hiển thị. Dữ liệu vẫn tích lũy nên bật lên là có ngay |

## Ngoài phạm vi

Trang quản trị để bật/tắt, tự bật theo ngưỡng, đổi giao diện bảng xếp hạng, chặn API.

## Rủi ro

- Biến chỉ có tác dụng lúc build: đổi biến mà không deploy lại thì web không đổi. Ghi rõ trong `deployment-guide.md`.
- Nếu workflow không truyền biến vào bước build thì bật cũng không có tác dụng. Có test canh ở cả hai workflow.
- **Quay lại:** đặt biến `true` rồi deploy lại, hoặc revert PR. Không có thay đổi dữ liệu.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Ẩn Bảng xếp hạng sau flag](./phase-01-hide-leaderboard-behind-flag.md) | Completed |

## Tiêu chí nghiệm thu

- [x] Không đặt biến, hoặc đặt khác `"true"`: sidebar không có mục Bảng xếp hạng; mở `/leaderboard` thì về `/questions` và không gọi API bảng xếp hạng.
- [x] Đặt `"true"`: sidebar và trang hoạt động như trước.
- [x] Hai workflow deploy truyền biến của environment vào bước build web.
- [x] Tài liệu nói rõ cách bật và rằng phải deploy lại.

<!-- slug: leaderboard-feature-flag -->
