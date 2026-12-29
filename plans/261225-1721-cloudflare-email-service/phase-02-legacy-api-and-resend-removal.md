---
phase: 2
title: "Legacy API and Resend removal"
status: completed
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: API cũ gửi qua REST API và gỡ hẳn Resend

## Goal

`apps/api` gửi biên lai, nhắc gia hạn và báo cáo điểm qua Cloudflare REST API; repo không còn dependency, biến môi trường hay docs vận hành nào trỏ tới Resend.

## Files

- Create: `apps/api/src/notification/cloudflare-email-client.ts` và `.test.ts`
- Modify: `apps/api/src/notification/notification.service.ts` và `.test.ts`, `src/config/payment-config.ts`, `src/grading/grading-email.service.ts` (comment) và `.test.ts`, `package.json`, `.env.example`, `pnpm-lock.yaml`
- Modify docs: `README.md`, `docs/{cloudflare-migration-maintenance-runbook,codebase-summary,deployment-guide,docker-hub-vps-deploy-runbook,system-architecture,project-changelog}.md`

## Thiết kế

- `POST https://api.cloudflare.com/client/v4/accounts/{account_id}/email/sending/send`, `Authorization: Bearer`, timeout 10 giây. Body gồm `from`, `to`, `subject`, `html`; `from` là chuỗi.
- Biến: `CLOUDFLARE_ACCOUNT_ID` (tên đã dùng cho R2, giờ thành bắt buộc), `CLOUDFLARE_EMAIL_API_TOKEN` (mới, chỉ cần quyền Email Sending: Edit), `EMAIL_FROM` (mặc định `noreply@writebuddy.io.vn`).
- Mặc định cũ `noreply@writebuddy.vn` không gửi được: `writebuddy.vn` không có bản ghi NS.
- Thành công khi HTTP 2xx, `success: true`, và người nhận không nằm trong `permanent_bounces` hay `suppressed_recipients`. Còn lại ném lỗi chỉ có HTTP status và mã số.
- Thiếu `CLOUDFLARE_ACCOUNT_ID` hoặc `CLOUDFLARE_EMAIL_API_TOKEN`: ném lỗi nêu tên biến ngay khi khởi động, giống SDK Resend lúc thiếu khóa. Health check sẽ hỏng và `deploy-api.yml` tự rollback, thay vì deploy xanh mà mất mail.
- `sendPaymentReceipt` và `sendRenewalReminder` vẫn không ném ra ngoài. SDK Resend trả `{ error }` thay vì ném nên `.catch` cũ bỏ sót lỗi; client mới ném nên lỗi được ghi log.

## Tests trước

1. Client gửi đúng URL, header, body; trả `message_id`.
2. HTTP lỗi, `success: false`, bounce, suppressed, lỗi mạng, thiếu cấu hình: đều ném, thông báo không chứa token hay địa chỉ.
3. `sendGradingReport` ném lại lỗi, từ chối URL không phải https trước khi gửi.
4. Biên lai lỗi thì ghi log và không ném.

## Verification

- `pnpm --filter @writebuddy/api test`, `pnpm run test:ci`
- `git grep -il resend -- . ':!plans' ':!docs/journals'` chỉ còn changelog và các chỗ `beforeSend`.

## Rollback

- Giữ `RESEND_API_KEY` và `RESEND_FROM_EMAIL` trong cấu hình env của VPS cho tới khi không còn image cũ nào là đích rollback. Image cũ không khởi động được nếu thiếu khóa, mà `deploy-api.yml` tự khởi động lại image cũ khi health check hỏng.
- Giữ tài khoản và DNS Resend cùng khoảng thời gian đó. Xóa cả hai là bước cuối, tách riêng.
