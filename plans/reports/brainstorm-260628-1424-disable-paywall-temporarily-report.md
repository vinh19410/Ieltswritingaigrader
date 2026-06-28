# Brainstorm Report: Temporarily Disable Paywall

**Date:** 2026-06-28  
**Request:** Disable paid features temporarily — let all users use for free  
**Decision:** Env var + targeted code changes (Option B)

---

## Problem Statement

Need to temporarily open all features to free users (e.g. for launch, promotion, testing) without:
- Breaking payment/subscription infrastructure
- Leaving stale "upgrade" CTAs visible to users
- Making rollback difficult

---

## Current Architecture

| Layer | File | Role |
|---|---|---|
| Main gate | `TierAwareQuotaGuard` | Checks `user.tier` → routes to ThrottleGuard (premium) or QuotaGuard (free, 3/day) |
| Free limit | `QuotaService` + `QuotaGuard` | Hard limit from `DAILY_GRADING_LIMIT` env, stored in `user_daily_quotas` |
| Premium throttle | `ThrottleGuard` | Soft cap 20/day, already has `config.enabled` DB flag |
| Frontend gate | `useHasActiveSubscription` | Drives `QuotaUsageBanner`, `QuotaBlockedView`, upgrade CTAs |

**Key insight:** A single `if (paywallDisabled) return true` in `TierAwareQuotaGuard` bypasses the entire enforcement chain. No DB changes needed.

---

## Evaluated Approaches

### Option A — Only change env var (`DAILY_GRADING_LIMIT=9999`)
- Pros: 1-minute change, zero code
- Cons: upgrade banners still visible, UX confusing, quota still tracked

### Option B — Env flag + minimal code changes ✅ CHOSEN
- Backend: `PAYWALL_DISABLED=true` → `TierAwareQuotaGuard` bypasses both guards
- Frontend: `VITE_PAYWALL_DISABLED=true` → new `usePaywallDisabled()` hook hides upgrade UI
- Rollback: remove 2 env vars + redeploy

### Option C — DB feature flag (like ThrottleConfig pattern)
- Toggle without redeploy, consistent with existing pattern
- Over-engineered for a temporary toggle; adds 1 DB read/request

---

## Agreed Solution: Option B

### Backend changes
**File:** `apps/api/src/throttle/tier-aware-quota.guard.ts`  
Add at top of `canActivate`:
```ts
if (process.env.PAYWALL_DISABLED === 'true') {
  (request as any).throttleMode = 'instant';
  return true;
}
```

No other backend files need changing.

### Frontend changes
1. **New hook** `apps/web/src/app/hooks/use-paywall-disabled.ts`
   ```ts
   export function usePaywallDisabled(): boolean {
     return import.meta.env.VITE_PAYWALL_DISABLED === 'true';
   }
   ```

2. **`quota-usage-banner.tsx`** — return null when `usePaywallDisabled()`
3. **`quota-blocked-view.tsx`** — hide upgrade CTA block when `usePaywallDisabled()`
4. **`renewal-reminder-banner.tsx`** — return null when `usePaywallDisabled()`
5. **`app-sidebar-menu.tsx`** — hide `/plans` nav item when `usePaywallDisabled()`

### Env vars to set (Render or .env)
```
PAYWALL_DISABLED=true           # API
VITE_PAYWALL_DISABLED=true      # Web
```

---

## What Is NOT Changed
- `SubscriptionService`, `PaymentService`, `QuotaService` — untouched
- DB data (subscriptions, quotas, users.tier) — untouched
- `/plans` page itself — still accessible by direct URL, just hidden from nav
- Webhook handlers — still receive & record payments

---

## Rollback
Remove both env vars → redeploy → paywall re-enabled. ~2 min.

---

## Risks
- Frontend/backend env var must be toggled together; if only one is set, UX will show "unlimited" but banners still appear (or vice versa) — document this in deployment runbook
- `user_daily_quotas` continues accumulating records (no functional impact)

---

## Success Criteria
- Free users can submit without hitting 429
- No upgrade banner, no "upgrade" CTA visible anywhere
- Revert by removing 2 env vars + redeploy

## Unresolved Questions
- None
