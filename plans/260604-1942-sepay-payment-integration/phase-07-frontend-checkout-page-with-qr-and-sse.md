---
phase: 7
title: "Frontend Checkout Page with QR and SSE"
status: pending
priority: P1
effort: "4h"
dependencies: [3]
---

# Phase 7: Frontend Checkout Page with QR and SSE

## Overview

Build the checkout flow: user selects plan → frontend creates order → displays QR code with countdown → listens via SSE for payment confirmation → shows success and redirects.

## Requirements

- Functional: Checkout page shows QR, 15-min countdown, payment instructions. SSE auto-detects payment. Success state with confetti/animation. Fallback poll on SSE reconnect.
- Non-functional: Works on mobile (QR visible, instructions clear). Responsive. Vietnamese copy.

## Architecture

```
/plans page → user clicks "Nâng cấp" → navigates to /checkout?tier=student&period=monthly
  → Checkout route calls POST /payment/orders
  → Displays QR image (from SePay URL) + countdown timer
  → Opens EventSource to GET /payment/orders/:id/stream
  → On "payment_confirmed" event → show success → redirect to /

Fallback: if SSE disconnects, poll GET /payment/orders/:id every 5s
```

## Related Code Files

- Create: `apps/web/src/routes/_fullscreen/checkout.tsx` (TanStack Router route)
- Create: `apps/web/src/app/components/checkout-qr-display.tsx`
- Create: `apps/web/src/app/components/checkout-countdown-timer.tsx`
- Create: `apps/web/src/app/components/checkout-success-view.tsx`
- Modify: `apps/web/src/app/api-client.ts` (add payment API functions)
- Modify: `apps/web/src/app/components/SubscriptionPlans.tsx` (enable buttons, link to checkout)
- Create: `packages/contracts/src/payment-contracts.ts` types already defined in Phase 1

## Implementation Steps

1. Add API client functions in `api-client.ts` (RT-12: use existing fetch + getAuthHeaders pattern):
   ```typescript
   export async function createOrder(body: CreateOrderRequest): Promise<CreateOrderResponse> {
     const res = await fetch(`${API_BASE_URL}/payment/orders`, {
       method: 'POST',
       headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
       body: JSON.stringify(body),
     });
     if (!res.ok) throw new Error('Failed to create order');
     return res.json();
   }
   
   export async function getOrderStatus(orderId: string): Promise<OrderStatusResponse> {
     const res = await fetch(`${API_BASE_URL}/payment/orders/${orderId}`, {
       headers: await getAuthHeaders(),
     });
     if (!res.ok) throw new Error('Failed to get order status');
     return res.json();
   }
   
   export async function cancelOrder(orderId: string): Promise<void> {
     const res = await fetch(`${API_BASE_URL}/payment/orders/${orderId}/cancel`, {
       method: 'POST',
       headers: await getAuthHeaders(),
     });
     if (!res.ok) throw new Error('Failed to cancel order');
   }
   ```

2. Create checkout route at `/_fullscreen/checkout.tsx`:
   - Read `tier` and `period` from search params
   - On mount: call `createOrder()` mutation
   - Render `CheckoutQrDisplay` with QR URL, order details
   - Manage state: loading → qr_displayed → confirmed → success

3. Implement `CheckoutQrDisplay`:
   ```tsx
   // Shows QR image (direct <img src={qrUrl} />), bank info, amount, order code
   // Instructions: "Quét mã QR hoặc chuyển khoản với nội dung: {orderCode}"
   // Manual transfer details: bank name, account number, amount, content
   ```

4. Implement `CheckoutCountdownTimer`:
   ```tsx
   // Counts down from expiresAt
   // When reaches 0: show "Đã hết hạn" + button to create new order
   // Visual: circular progress or simple mm:ss display
   ```

5. Implement fetch-based SSE listener hook (chosen over EventSource for auth header support):
   ```typescript
   function useOrderStream(orderId: string, onConfirmed: () => void, onExpired: () => void) {
     useEffect(() => {
       const controller = new AbortController();
       
       async function connect() {
         const token = await getToken();
         const res = await fetch(`${API_BASE}/payment/orders/${orderId}/stream`, {
           headers: { Authorization: `Bearer ${token}` },
           signal: controller.signal,
         });
         
         const reader = res.body!.getReader();
         const decoder = new TextDecoder();
         
         while (true) {
           const { done, value } = await reader.read();
           if (done) break;
           const text = decoder.decode(value);
           const lines = text.split('\n').filter(l => l.startsWith('data: '));
           for (const line of lines) {
             const data = JSON.parse(line.slice(6));
             if (data.event === 'payment_confirmed') onConfirmed();
             if (data.event === 'expired') onExpired();
           }
         }
       }
       
       connect().catch(() => { /* fallback to polling */ });
       return () => controller.abort();
     }, [orderId]);
   }
   ```

6. Add poll fallback: if SSE connection fails, poll `getOrderStatus()` every 5s.

7. Add cancel button on checkout page:
   ```tsx
   // "Hủy đơn" button → POST /payment/orders/:id/cancel → navigate back to /plans
   // Show confirmation: "Bạn có chắc muốn hủy đơn hàng?"
   ```

8. `CheckoutSuccessView`: green checkmark, "Thanh toán thành công! Bạn đã là thành viên Student.", button "Về trang chủ".

9. Update `SubscriptionPlans.tsx`:
   - Remove `disabled` from upgrade button
   - onClick navigates to `/checkout?tier=student&period={monthly|yearly}`
   - Keep disabled state only if user already has active subscription for that tier
   - RT-14: Remove "7 ngày dùng thử miễn phí" copy (trial not supported)

## Success Criteria

- [ ] Clicking upgrade on /plans navigates to checkout with correct params
- [ ] QR code displays correctly and is scannable
- [ ] Countdown timer shows remaining time, handles expiry
- [ ] SSE receives payment_confirmed and transitions to success view
- [ ] Poll fallback works when SSE unavailable
- [ ] Cancel button allows user to abort and return to /plans
- [ ] Mobile responsive (QR visible, instructions readable)
- [ ] Manual transfer instructions shown alongside QR
- [ ] `pnpm run typecheck` passes
- [ ] Dev server renders checkout without errors

## Risk Assessment

- Fetch ReadableStream works in all modern browsers (Chrome 43+, Firefox 65+, Safari 10.1+). No polyfill needed for target audience.
- QR image from `qr.sepay.vn` may be slow — add loading skeleton. Consider caching or proxying if needed.
- User closes tab during payment: when they return, /plans page should check for pending orders and show "Đang chờ thanh toán" state.
