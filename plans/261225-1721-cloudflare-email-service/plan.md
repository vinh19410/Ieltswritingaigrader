---
title: "Chuyển gửi mail từ Resend sang Cloudflare Email Service"
description: "apps/api-worker gửi qua binding send_email, apps/api gửi qua REST API; gỡ hẳn Resend khỏi code, dependency, env và docs."
status: completed
priority: P1
effort: "4h"
branch: vinh19410/feat-cloudflare-email-service
tags: [backend, api, infra]
blockedBy: []
blocks: []
issue: 323
created: 2026-12-25
---

# Chuyển gửi mail từ Resend sang Cloudflare Email Service

## Overview

Quên mật khẩu, xác minh email, biên lai, nhắc gia hạn và báo cáo điểm đều gửi qua Cloudflare Email Service. Cả hai API đều đổi, vì `apps/api` vẫn phục vụ production.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Worker gửi mail qua binding send_email](./phase-01-start.md) | Completed |
| 2 | [Phase 2: Legacy API and Resend removal](./phase-02-legacy-api-and-resend-removal.md) | Completed |

## Success Criteria

- [ ] Không còn lời gọi, dependency, biến môi trường hay docs vận hành nào dùng Resend.
- [ ] Mail đặt lại mật khẩu đi qua `env.EMAIL.send()`; lỗi tạm thời được queue thử lại, lỗi vĩnh viễn được ack và ghi log.
- [ ] Log không chứa link đặt lại mật khẩu, địa chỉ email hay API token.
- [ ] `pnpm run test:ci` xanh.

## Việc của người vận hành (ngoài repo)

Kiểm tra DNS công khai ngày 2026-12-25: `writebuddy.io.vn` dùng DNS Cloudflare nhưng chưa có bản ghi `cf-bounce`, tức là chưa bật Email Sending. Phải xong các việc sau trước khi merge vào `main` (merge tự deploy API lên VPS) và trước khi deploy Worker, nếu không mail sẽ không đi:

1. Bật Email Sending cho `writebuddy.io.vn` (Dashboard hoặc `wrangler email sending enable`). Domain chưa có `_dmarc`, Cloudflare sẽ thêm `v=DMARC1; p=reject;`: mọi nguồn khác gửi mail bằng domain này phải có DKIM hoặc SPF khớp domain.
2. Tài khoản cần Workers Paid để gửi tới người nhận bất kỳ.
3. VPS: đặt `CLOUDFLARE_EMAIL_API_TOKEN`, `EMAIL_FROM`; kiểm tra `CLOUDFLARE_ACCOUNT_ID` đúng tài khoản giữ domain; chưa xóa `RESEND_*` (xem Rollback ở phase 2).
4. Worker: đặt `EMAIL_FROM` bằng `wrangler secret put` ở môi trường được phép gửi mail (biến thường trên Dashboard bị xóa ở lần deploy sau).
5. Kiểm tra hạn mức ngày của tài khoản và gửi thử một mail thật qua REST theo deployment guide.

## Rủi ro

| Rủi ro | Xử lý |
| --- | --- |
| Deploy trước khi bật domain hoặc thiếu token | API cũ không khởi động khi thiếu token; Worker đưa mail vào DLQ; runbook có cổng kiểm tra |
| Hạn mức ngày của tài khoản mới thấp và không công bố | Biên lai và báo cáo điểm thử lại sau 6 giờ; link đặt lại mật khẩu hết hạn sau 60 phút nên **sẽ mất** khi cạn hạn mức. Xác nhận hạn mức là cổng trước cutover |
| Không có idempotency key | Xem phase 1 |

## Red Team Review

### Session — 2026-12-25

Hai reviewer độc lập, 11 phát hiện, gộp còn 9: nhận 9, bác 0.

| # | Phát hiện | Mức | Áp dụng |
| --- | --- | --- | --- |
| 1 | Binding trong file commit làm Staging tự gửi mail thật | High | Phase 1: `EMAIL_FROM` không có mặc định |
| 2 | Retry không độ trễ nên lỗi hạn mức vào DLQ ngay | High | Phase 1: `retryDelaySeconds` |
| 3 | Bỏ `RESEND_API_KEY` khỏi VPS làm rollback tự động sập API | High | Phase 2: Rollback |
| 4 | Thiếu token mà vẫn khởi động thì deploy xanh nhưng mất mail | High | Phase 2: ném lỗi khi khởi động |
| 5 | Lỗi cấu hình bị ack nên mất mail | Medium | Phase 1: chuyển sang retry rồi DLQ |
| 6 | Bỏ `sendKey` làm rollback mất mail auth | Medium | Phase 1: giữ thêm một bản phát hành |
| 7 | `LOCAL_DEV_MODE` bật nhầm làm lộ link | Medium | Phase 1: kiểm tra host loopback |
| 8 | Binding gửi được từ mọi địa chỉ | Medium | Phase 1: `allowed_sender_addresses` |
| 9 | Bỏ `sendKey` nhưng sót `auth-integration.test.ts` | Medium | Hết hiệu lực do mục 6 |

## Validation Log

### Session 1 — 2026-12-25

- Đã kiểm chứng: danh sách file phủ mọi chỗ dùng Resend; endpoint REST và mã lỗi theo docs Cloudflare; DNS của `writebuddy.io.vn` và `writebuddy.vn`; SDK Resend ném lỗi khi thiếu khóa.
- [UNVERIFIED] Tên quyền token chính xác cho REST: docs ghi "Email Sending: Edit" ở ví dụ SMTP. Người vận hành xác nhận khi tạo token.
- Không còn quyết định nào cần hỏi: phạm vi "ngừng hẳn Resend" bao gồm cả API cũ. Hai file phase đã khớp với `plan.md`. Failed: 0.
