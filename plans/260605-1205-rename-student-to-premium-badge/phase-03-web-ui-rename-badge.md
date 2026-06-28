---
phase: 3
title: "Web UI Rename + Badge"
status: pending
priority: P1
effort: "30min"
dependencies: [1]
---

# Phase 3: Web UI Rename + Badge

## Overview

Update all frontend "Student" labels to "Premium" and add gradient badge next to user name in sidebar AccountMenu trigger.

## Related Code Files

- Modify: `apps/web/src/app/components/account-menu.tsx` — add Premium badge
- Modify: `apps/web/src/app/components/subscription-status-card.tsx` — 5 occurrences
- Modify: `apps/web/src/app/components/SubscriptionPlans.tsx` — pricing card + property access rename
- Modify: `apps/web/src/app/components/renewal-reminder-banner.tsx` — text + tier param
- Modify: `apps/web/src/app/components/quota-usage-banner.tsx` — CTA text
- Modify: `apps/web/src/app/components/checkout-success-view.tsx` — "Student" text
- Modify: `apps/web/src/routes/_fullscreen/checkout.tsx` — default tier + fix dynamic tier usage
- ~~`app-sidebar-menu.tsx`~~ — no "Student" references exist; skip

## Implementation Steps

### Badge (account-menu.tsx)

1. Import `useHasActiveSubscription` hook
2. Add badge next to `fullName` in the trigger button:

```tsx
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";

// Inside component:
const hasActiveSub = useHasActiveSubscription();

// Replace the name <p> with a flex container:
<div className="flex items-center gap-1.5">
  <p className="truncate text-sm font-medium text-sidebar-foreground">
    {fullName}
  </p>
  {hasActiveSub && (
    <span className="shrink-0 rounded-full bg-gradient-to-r from-purple-500 to-blue-500 px-2 py-0.5 text-[10px] font-semibold text-white">
      Premium
    </span>
  )}
</div>
```

### Label Updates

3. Grep all frontend "Student" / `'student'` references:
   ```bash
   grep -rn "student\|Student" apps/web/src/ --include="*.ts" --include="*.tsx"
   ```

4. **subscription-status-card.tsx** — ALL 5 occurrences:
   - Line 57: `"Nâng cấp lên Student"` → `"Nâng cấp lên Premium"`
   - Line 85: `"Gói Student đã hết hạn"` → `"Gói Premium đã hết hạn"`
   - Line 123: `<Badge>Student</Badge>` → `<Badge>Premium</Badge>`
   - Line 169: `"hủy gói Student?"` → `"hủy gói Premium?"`
   - Line 198: `search: { tier: "student", ... }` → `tier: "premium"`

5. **SubscriptionPlans.tsx**:
   - Line 14: `const studentTier = PRICING_TIERS.student` → `const premiumTier = PRICING_TIERS.premium`
   - Line 16: `const studentPrice` → `const premiumPrice` (update all downstream uses of `studentPrice`)
   - Line 19: `const studentPeriod` → `const premiumPeriod` (update all downstream uses)
   - Line 112: `tier: "student"` → `tier: "premium"` in navigation search param
   - All JSX references to `studentTier.*`, `studentPrice`, `studentPeriod` → `premiumTier.*`, `premiumPrice`, `premiumPeriod`

6. **renewal-reminder-banner.tsx**:
   - `"Gói Student"` → `"Gói Premium"`
   - Line 51: `tier: "student"` search param → `"premium"`

7. **quota-usage-banner.tsx**: `"Nâng cấp Student"` → `"Nâng cấp Premium"`

8. **checkout-success-view.tsx**: `"thành viên Student"` → `"thành viên Premium"`

9. **checkout.tsx** (route):
   - Line 18: default tier `"student"` → `"premium"`
   - Line 39: fix to use dynamic `tier` variable instead of hardcoded string:
     ```tsx
     // Before:
     const result = await createOrder({ tier: "student", period: period as OrderPeriod })
     // After (use tier from search params):
     const result = await createOrder({ tier: tier as 'premium', period: period as OrderPeriod })
     ```

10. Type check: `pnpm --filter=web exec tsc --noEmit`

## Success Criteria

- [ ] Badge visible next to username when subscription active
- [ ] Badge NOT visible for free users
- [ ] Badge style: purple→blue gradient, white text, rounded-full, text-[10px]
- [ ] subscription-status-card.tsx: all 5 "Student" occurrences replaced
- [ ] SubscriptionPlans.tsx: PRICING_TIERS.premium accessed, local vars renamed to `premiumTier/Price/Period`
- [ ] checkout.tsx: uses dynamic tier variable, default is `"premium"`
- [ ] Zero "Student" text in frontend
- [ ] Web builds without type errors
