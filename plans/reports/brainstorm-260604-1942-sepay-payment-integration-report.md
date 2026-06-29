# Brainstorm: SePay Payment Integration for "Upgrade to Student"

## Problem Statement

WriteBuddy has tier system (free/student/pro), quota enforcement, and pricing UI fully built — but zero payment infrastructure. All "Upgrade" buttons disabled. Need to wire payment flow so users can actually pay and get Student tier activated.

## Requirements

| Aspect | Decision |
|--------|----------|
| Provider | SePay (VietQR) — account chưa có |
| Tier | Student only (59,000đ/tháng, 499,000đ/năm) |
| Billing model | User chọn: mua lẻ hoặc auto-renew (reminder-based, không auto-charge) |
| Confirmation UX | SSE real-time push (leverage existing Redis/BullMQ) |
| Expiry behavior | Hard downgrade ngay khi hết hạn |
| Reminder | Email (Resend) + in-app banner, 3 ngày trước hết hạn |
| Order TTL | 15 phút |
| Sub management | View status, cancel, upgrade/renew, payment history |

## Constraint: SePay = QR Bank Transfer

- Không lưu card, không auto-charge
- "Auto-renew" = reminder-based: nhắc user scan QR lại trước hết hạn
- Webhook-based confirmation: SePay gửi POST khi nhận được tiền
- Delay 30s–5min từ lúc chuyển khoản đến webhook

## Evaluated Approaches

### A: Polling-based (Rejected)

- Frontend poll mỗi 5s check order status
- Pros: Đơn giản, ít code
- Cons: Tốn resource, UX lag 5-10s, không scale tốt
- **Rejected**: UX kém, đã có Redis/BullMQ infra

### B: SSE Real-time (Chosen)

- Frontend open SSE connection sau khi tạo order
- Backend nhận webhook → publish Redis event → SSE push
- Pros: Real-time UX, tận dụng infra sẵn có
- Cons: Phức tạp hơn chút (SSE endpoint + Redis pub/sub)
- **Chosen**: Better UX, phù hợp stack hiện tại

## Final Architecture

```
Frontend (React) ──POST /orders──▶ NestJS API ──▶ MongoDB
       ◀──SSE /orders/:id/stream──┘      │
                                          │ webhook
                                   SePay ─┘
                                   
BullMQ/Redis: cron expiry, reminders
Resend: email receipt + reminder
```

### Payment Flow

1. User clicks "Upgrade" → POST /orders
2. API generates unique transferContent → returns QR data
3. Frontend displays QR + opens SSE to /orders/:id/stream
4. User scans QR, transfers money
5. SePay webhook → POST /webhooks/sepay
6. API matches by transferContent → order completed
7. Creates/extends subscription → user.tier = "student"
8. Redis publish → SSE pushes "payment_confirmed"
9. Frontend redirects to success

### New Collections

- `orders`: userId, tier, period, amount, transferContent, status, expiresAt
- `subscriptions`: userId, tier, period, startDate, endDate, autoRenew, status
- `transactions`: userId, orderId, amount, sepayTransactionId, transactionDate

### New API Modules

- `payment/` — Order CRUD, QR gen, webhook, SSE
- `subscription/` — Activate, cancel, expiry check, tier sync
- `notification/` — Resend email + in-app flag
- `scheduler/` — BullMQ crons (expire orders 15min, sub expiry daily, reminders daily)

### Frontend Changes

- Checkout page: QR + countdown + SSE + success redirect
- Subscription settings: current plan, end date, auto-renew toggle, cancel
- Payment history: transaction list
- Renewal banner: in-app 3 days before expiry
- Enable pricing buttons (remove disabled state)

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Webhook delay/failure | Retry + admin manual verify |
| Duplicate payments | Unique transferContent, idempotent webhook |
| SSE miss on reconnect | Frontend polls on reconnect; sub page reads DB |
| SePay downtime | Manual transfer instructions + admin activation |

## Success Metrics

- User can complete full checkout → see tier activated within 1 minute
- Expired subs downgrade within cron cycle (daily)
- Reminder emails sent 3 days before expiry
- Zero duplicate subscription activations

## Next Steps

→ Create implementation plan with phased approach
→ SePay account registration (manual step by user)
→ Resend account setup
