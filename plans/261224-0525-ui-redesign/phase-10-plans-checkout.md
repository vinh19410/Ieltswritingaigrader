---
phase: 10
title: "Gói và thanh toán"
status: pending
depends_on: [3]
---

# Pha 10 — Gói và thanh toán

## Mục tiêu

Chỉ đổi cách trình bày. Giá lấy từ `PRICING_TIERS`; không viết cứng số tiền trong JSX hay chuỗi dịch.

Đặc tả: [mục 3.6](design-spec.md#36-gói-routes_fullscreenplanstsx-subscriptionplanstsx), [mục 4](design-spec.md#4-các-màn-prototype-không-có) dòng "Thanh toán".

## File Ownership

**Sửa**
- `src/routes/_fullscreen/{plans,checkout}.tsx`
- `src/app/components/{SubscriptionPlans,checkout-qr-display,checkout-countdown-timer,checkout-success-view,subscription-status-card,subscription-payment-history}.tsx`
- `src/i18n/locales/{vi,en}/billing.json`

**Tạo:** `test/billing-presentation.test.tsx`

**Không sửa:** `checkout-order-stream.ts`, `api-client.ts`, `use-has-active-subscription.ts`, `use-paywall-disabled.ts`.

## Các bước

1. Hai thẻ Free và Premium, công tắc tháng/năm dùng `ui/switch`. Mức tiết kiệm tính từ dữ liệu: 12 × giá tháng − giá năm (hiện là 209.000đ).
2. Người đã có Premium thấy "Gói hiện tại". Tắt thu phí (`VITE_PAYWALL_DISABLED`) thì giữ hành vi cũ.
3. Thanh toán: 5 trạng thái theo đặc tả. QR luôn trên nền trắng. Nút sao chép nội dung chuyển khoản và số tiền; nội dung chuyển khoản sao chép **đúng từng ký tự**, số tiền không có dấu chấm.
4. Lịch sử thanh toán, thẻ gói: theo token mới.

## Tiêu chí nghiệm thu

- Test xác nhận giá trên màn khớp `PRICING_TIERS` và Pro không hiện.
- Không có câu "kích hoạt trong 30 giây" hay "hủy bất cứ lúc nào".
- Giả lập đủ: đang tạo, chờ chuyển, thành công, hết hạn, lỗi. Hết hạn che hẳn QR và có "Tạo đơn mới".
- Sao chép thất bại (trình duyệt chặn) có thông báo; chữ vẫn chọn tay được.
- 390px: quét hoặc sao chép được mà không phải phóng to.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/billing-presentation.test.tsx test/checkout-order-stream.test.ts \
  test/i18n-locale-parity.test.ts
```

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Tạo hai đơn do hiệu ứng chạy lại sau khi đổi JSX | Đếm lời gọi tạo đơn khi mở trang | Không đổi điều kiện và danh sách phụ thuộc của effect |
| Nội dung chuyển khoản bị cắt hoặc xuống dòng khi sao chép | Test so chuỗi | Lấy từ dữ liệu, không lấy từ DOM |
| Màn thành công không hiện khi luồng SSE đứt | Giả lập mất kết nối | Logic cũ giữ nguyên; chỉ kiểm lại |

## Rollback

Revert commit; độc lập với các pha khác. Không đụng đơn hàng.
