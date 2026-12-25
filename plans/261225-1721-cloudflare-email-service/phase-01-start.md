---
phase: 1
title: "Worker gửi mail qua binding send_email"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Worker gửi mail qua binding send_email

## Goal

`apps/api-worker` gửi cả ba loại mail (đặt lại/xác minh mật khẩu, biên lai, báo cáo điểm) bằng `env.EMAIL.send()`, không còn gọi `api.resend.com`.

## Files

- Create: `apps/api-worker/src/services/email-client.ts`, `apps/api-worker/test/email-client.test.ts`
- Delete: `apps/api-worker/src/services/resend-client.ts`
- Modify: `apps/api-worker/wrangler.toml`, `src/env.ts`, `src/queues/{auth-email-handler,payment-receipt-handler,grading-email-service,events-consumer,queue-types}.ts`, `.dev.vars.example`, `README.md`
- Modify test: `test/{auth-email-queue,grading-email-queue,tracking-stream-ram}.test.ts`

## Thiết kế

- `wrangler.toml`: `[[send_email]] name = "EMAIL"`, `allowed_sender_addresses = ["noreply@writebuddy.io.vn"]`. Không đặt `remote = true`, để dev local không gửi mail thật.
- `WorkerEnv`: `EMAIL?: SendEmail`, `EMAIL_FROM?: string` thay `RESEND_API_KEY`, `RESEND_FROM_EMAIL`.
- `EMAIL_FROM` là công tắc theo môi trường và **không có mặc định**: thiếu `EMAIL_FROM` hoặc thiếu binding thì `skipped` kèm cảnh báo. Binding nằm trong file commit nên nếu có mặc định, mọi bản Staging sẽ tự gửi mail thật.
- `sendEmail(input, env)` trả `sent | skipped | permanent_error(code)`, hoặc ném `EmailTransientError` có `retryDelaySeconds`.
  - Vĩnh viễn (ack): chỉ các mã gắn với chính message: `E_VALIDATION_ERROR`, `E_FIELD_MISSING`, `E_TOO_MANY_*`, `E_CONTENT_TOO_LARGE`, `E_RECIPIENT_NOT_ALLOWED`, `E_RECIPIENT_SUPPRESSED`, `E_DELIVERY_FAILED`, `E_HEADER*`, và `TypeError`.
  - Còn lại (hạn mức, lỗi nội bộ, lỗi cấu hình domain/tài khoản, mã lạ): queue thử lại rồi vào DLQ, vì người vận hành sửa được và message vẫn còn giá trị.
  - Độ trễ: 60 giây; `E_DAILY_LIMIT_EXCEEDED` 6 giờ, 5 lần thử lại phủ hơn 24 giờ. Mail auth quá hạn 60 phút bị bỏ như hiện nay.
  - Log chỉ ghi mã lỗi. `message` của lỗi có thể chứa địa chỉ người nhận.
- Dev local: chỉ in link ra console khi `LOCAL_DEV_MODE=true` **và** host của link là loopback. Nhờ vậy bật nhầm biến này trên bản deploy không làm lộ link.
- **Không có idempotency key.** Báo cáo điểm khóa trong `grading_email_sends`. Mail có thể trùng khi queue giao lại message sau lúc đã gửi, hoặc khi Cloudflare báo lỗi nội bộ sau lúc đã nhận mail; trùng thì vô hại (cùng nội dung, cùng link), nên không thêm bảng D1.
- Giữ `AuthEmailQueueMessage.sendKey` thêm một bản phát hành: nếu rollback, bản cũ dùng nó làm idempotency key của Resend.

## Tests trước

1. Mail auth: `EMAIL.send` nhận đúng from/to/subject/html có link đã escape.
2. Mã tạm thời, mã cấu hình và mã lạ thì retry với đúng độ trễ; mã gắn với message thì ack; log không có link hay địa chỉ, kể cả khi `message` của lỗi chứa địa chỉ.
3. Thiếu binding hoặc `EMAIL_FROM` thì ack, có cảnh báo.
4. Dev local in link loopback, không gọi `EMAIL.send`; link không phải loopback thì không bao giờ vào log.
5. Báo cáo điểm: lỗi tạm thời trả lại lượt trong ngày và khóa; lỗi vĩnh viễn ghi `failed` kèm mã; gửi đúng một lần.

## Verification

- `pnpm --filter @writebuddy/api-worker typecheck`
- `pnpm --filter @writebuddy/api-worker test`
- `pnpm --filter @writebuddy/api-worker build` (dry-run liệt kê binding `EMAIL`)
