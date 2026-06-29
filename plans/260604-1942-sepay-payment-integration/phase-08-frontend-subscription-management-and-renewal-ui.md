---
phase: 8
title: "Frontend Subscription Management and Renewal UI"
status: pending
priority: P2
effort: "3h"
dependencies: [4, 7]
---

# Phase 8: Frontend Subscription Management and Renewal UI

## Overview

Build subscription management UI: view current plan status, toggle auto-renew, cancel subscription, view payment history. Add in-app renewal reminder banner for users approaching expiry.

## Requirements

- Functional: Subscription section in profile/settings showing plan, expiry date, auto-renew toggle, cancel button. Payment history table. Renewal banner 3 days before expiry.
- Non-functional: Responsive, Vietnamese copy, confirmation dialogs for destructive actions.

## Architecture

```
Profile/Settings page → Subscription tab/section
  ├── Current plan card (tier, endDate, status badge)
  ├── Auto-renew toggle (PATCH /subscription)
  ├── Cancel button (POST /subscription/cancel) with confirm dialog
  └── Payment history table (GET /subscription/transactions)

Renewal banner (global layout component)
  → Check user.renewalReminderAt flag
  → Show dismissible banner with "Gia hạn ngay" CTA → links to /checkout
```

## Related Code Files

- Create: `apps/web/src/app/components/subscription-status-card.tsx`
- Create: `apps/web/src/app/components/subscription-payment-history.tsx`
- Create: `apps/web/src/app/components/renewal-reminder-banner.tsx`
- Modify: `apps/web/src/routes/_app/profile.tsx` (add subscription section — RT-8 path fix)
- Modify: `apps/web/src/app/api-client.ts` (add subscription API functions)
- Modify: `apps/web/src/app/components/sidebar.tsx` or layout (add renewal banner)

## Implementation Steps

1. Add API client functions (RT-12: use existing fetch + getAuthHeaders pattern):
   ```typescript
   export async function getSubscription(): Promise<SubscriptionResponse | null> {
     const res = await fetch(`${API_BASE_URL}/subscription`, {
       headers: await getAuthHeaders(),
     });
     if (res.status === 404) return null;
     if (!res.ok) throw new Error('Failed to get subscription');
     return res.json();
   }
   
   export async function toggleAutoRenew(autoRenew: boolean): Promise<void> {
     const res = await fetch(`${API_BASE_URL}/subscription`, {
       method: 'PATCH',
       headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
       body: JSON.stringify({ autoRenew }),
     });
     if (!res.ok) throw new Error('Failed to toggle auto-renew');
   }
   
   export async function cancelSubscription(): Promise<void> {
     const res = await fetch(`${API_BASE_URL}/subscription/cancel`, {
       method: 'POST',
       headers: await getAuthHeaders(),
     });
     if (!res.ok) throw new Error('Failed to cancel subscription');
   }
   
   export async function getTransactionHistory(): Promise<TransactionResponse[]> {
     const res = await fetch(`${API_BASE_URL}/subscription/transactions`, {
       headers: await getAuthHeaders(),
     });
     if (!res.ok) throw new Error('Failed to get transaction history');
     return res.json();
   }
   ```

2. Create `SubscriptionStatusCard`:
   ```tsx
   // Displays:
   // - Tier badge (Student) with color
   // - Period (Hàng tháng / Hàng năm)
   // - Start date / End date
   // - Status: Active (green), Cancelled (yellow), Expired (red)
   // - Auto-renew toggle (Switch component)
   // - Cancel button (with AlertDialog confirmation)
   //
   // If no subscription: show "Gói miễn phí" with upgrade CTA
   ```

3. Create `SubscriptionPaymentHistory`:
   ```tsx
   // Table columns: Ngày | Số tiền | Mã giao dịch | Ngân hàng
   // Sort by date desc
   // Empty state: "Chưa có giao dịch nào"
   // Format amount as VND with dot separator (59.000đ)
   ```

4. Add subscription section to profile page:
   - Use TanStack Query: `useQuery({ queryKey: ['subscription'], queryFn: getSubscription })`
   - Invalidate on toggle/cancel mutation success

5. Implement cancel flow:
   ```tsx
   // AlertDialog: "Bạn có chắc muốn hủy gói Student?"
   // "Bạn vẫn có thể sử dụng đến ngày {endDate}. Sau đó sẽ chuyển về gói miễn phí."
   // Confirm → POST /subscription/cancel → invalidate query → show toast
   ```

6. Create `RenewalReminderBanner`:
   ```tsx
   // Shown when user has renewalReminderAt flag set
   // Yellow/amber banner at top of main content area
   // "Gói Student của bạn sắp hết hạn vào {date}. Gia hạn ngay để tiếp tục sử dụng."
   // CTA button: "Gia hạn" → navigates to /checkout?tier=student&period={current period}
   // Dismiss button (X) → hides for session (localStorage flag)
   ```

7. Add banner to app layout (inside sidebar shell or above main content):
   - Fetch user profile data that includes `renewalReminderAt`
   - Conditionally render banner

8. Update `SubscriptionPlans.tsx` to show "Gói hiện tại" badge on active tier and disable its button.

## Success Criteria

- [ ] Subscription card shows correct plan info when user has active sub
- [ ] Free users see upgrade CTA instead of subscription details
- [ ] Auto-renew toggle works and persists
- [ ] Cancel confirmation dialog, then updates UI state
- [ ] Payment history displays transactions correctly
- [ ] Renewal banner appears when renewalReminderAt is set
- [ ] Banner dismissible per session
- [ ] "Gia hạn" navigates to checkout with correct params
- [ ] Mobile responsive
- [ ] `pnpm run typecheck` passes

## Risk Assessment

- User profile page structure: need to check current profile/settings implementation to find the right place to add subscription section. May need a new tab or accordion section.
- `renewalReminderAt` flag needs to be included in the user data fetched by frontend. May need a new API endpoint or extend existing user profile endpoint.
