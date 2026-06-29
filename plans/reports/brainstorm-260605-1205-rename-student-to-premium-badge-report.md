# Brainstorm: Rename "Student" → "Premium" + Gradient Badge

## Problem Statement

Current paid tier named "Student" — not premium enough. Need:
1. Rename tier from "Student" to "Premium" across entire system (ID, types, DB, UI)
2. Add gradient badge (purple→blue) next to user name in sidebar trigger to indicate active subscription

## Requirements

- **Expected output**: Tier renamed system-wide; gradient badge visible in sidebar footer next to username for active subscribers
- **Acceptance criteria**: All "Student" references become "Premium"; badge only shows when `subscription.status === 'active'`; payment flow still works end-to-end
- **Scope boundary**: No new tier additions, no pricing changes, no new subscription features
- **Constraints**: Monorepo deploy (contracts + API + web together); MongoDB migration needed for existing records
- **Touchpoints**:
  - `packages/contracts/src/pricing-tiers.ts` — tier ID + constant
  - `packages/contracts/src/payment-contracts.ts` — `CreateOrderRequest.tier` literal
  - `apps/api/src/subscription/subscription.service.ts` — tier references
  - `apps/api/src/payment/` — order creation, webhook handling
  - `apps/web/src/app/components/account-menu.tsx` — add badge
  - `apps/web/src/app/components/subscription-status-card.tsx` — label updates
  - `apps/web/src/app/components/SubscriptionPlans.tsx` — pricing page
  - `apps/web/src/app/components/renewal-reminder-banner.tsx` — text
  - `apps/web/src/app/components/quota-usage-banner.tsx` — CTA text
  - `apps/web/src/app/components/app-sidebar-menu.tsx` — upgrade CTA text
  - MongoDB collections: `users`, `subscriptions`, `orders`

## Evaluated Approaches

### Badge Implementation

| Approach | Pros | Cons |
|----------|------|------|
| Tailwind gradient classes on shadcn Badge | Simple, consistent with existing UI | Limited to Tailwind palette |
| Custom CSS gradient + Badge variant | Full color control, reusable variant | Slightly more setup |
| Inline style gradient | Maximum flexibility | Not maintainable |

**Chosen**: Tailwind gradient on shadcn Badge — `bg-gradient-to-r from-purple-500 to-blue-500 text-white text-xs rounded-full`

### Rename Strategy

| Approach | Pros | Cons |
|----------|------|------|
| UI labels only | Zero risk, no migration | Inconsistent, confusing for devs |
| Full rename (ID + labels + DB) | Clean, consistent everywhere | Needs DB migration |
| Labels + types, keep DB value | No migration | Leaky abstraction |

**Chosen**: Full rename — clean codebase, one-time migration cost is low (simple string update)

## Final Design

### Badge spec
- Position: right of user name in AccountMenu trigger (sidebar footer)
- Style: `bg-gradient-to-r from-purple-500 to-blue-500 text-white text-xs font-medium px-2 py-0.5 rounded-full`
- Condition: only when `hasActiveSubscription === true`
- Text: "Premium"

### Rename scope
- Tier ID: `'student'` → `'premium'` everywhere
- Type: `TierId = 'free' | 'premium' | 'pro'`
- Pricing constant key: `PRICING_TIERS.premium`
- DB migration: bulk update `tier` field in `users`, `subscriptions`, `orders` collections

## Risks

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Existing orders in DB still say 'student' | Medium | Migration script before deploy |
| API + Web type mismatch during deploy | Low | Monorepo atomic deploy |
| SePay webhook breaking | Low | Webhook uses orderCode, not tier string |
| Cached frontend showing old labels | Low | Vite cache bust on deploy |

## Next Steps

Create implementation plan with phases:
1. Contracts rename
2. API update + migration script
3. Web UI rename + badge implementation
4. E2E verification
