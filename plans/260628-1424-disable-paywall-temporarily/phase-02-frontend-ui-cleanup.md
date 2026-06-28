---
phase: 2
title: "Frontend UI cleanup"
status: done
priority: P1
dependencies: [1]
---

# Phase 2: Frontend UI cleanup

## Overview

Create a `usePaywallDisabled()` hook driven by `VITE_PAYWALL_DISABLED` env var. Apply it to 4 components that show upgrade CTAs. When the flag is true, those components return null or hide the upgrade-specific content.

## Requirements

- Functional: All upgrade banners, blocked views, renewal reminders, and `/plans` sidebar nav item are hidden when `VITE_PAYWALL_DISABLED=true`
- Non-functional: No layout shift; components still render their non-upgrade content (e.g. `QuotaUsageBanner` can return null entirely since the only purpose is upgrade messaging)

## Related Code Files

- Create: `apps/web/src/app/hooks/use-paywall-disabled.ts`
- Modify: `apps/web/src/app/components/quota-usage-banner.tsx`
- Modify: `apps/web/src/app/components/quota-blocked-view.tsx`
- Modify: `apps/web/src/app/components/renewal-reminder-banner.tsx`
- Modify: `apps/web/src/app/components/app-sidebar-menu.tsx`

## Implementation Steps

1. **Create hook** `apps/web/src/app/hooks/use-paywall-disabled.ts`:
   ```ts
   export function usePaywallDisabled(): boolean {
     return import.meta.env.VITE_PAYWALL_DISABLED === 'true';
   }
   ```

2. **`quota-usage-banner.tsx`** — return null at top of component when disabled:
   ```ts
   const paywallDisabled = usePaywallDisabled();
   if (paywallDisabled) return null;
   ```
   Place after hooks, before any conditional renders.

3. **`quota-blocked-view.tsx`** — hide upgrade CTA block when disabled.
   The component currently shows a `Lock` icon + title + upgrade button.
   When `paywallDisabled`, render only the "reset time" info without the upgrade button and lock icon, or return null entirely since the backend will never block.
   Simplest: `if (paywallDisabled) return null;` — the backend won't send a 429 so this view never triggers anyway.

4. **`renewal-reminder-banner.tsx`** — return null when disabled:
   ```ts
   const paywallDisabled = usePaywallDisabled();
   if (paywallDisabled) return null;
   ```
   Place after existing hooks (before the early return on `dismissed`).

5. **`app-sidebar-menu.tsx`** — hide `/plans` nav item:
   Find the nav item linking to `/plans` (line ~124) and wrap with:
   ```tsx
   {!paywallDisabled && (
     <NavItem to="/plans">...</NavItem>
   )}
   ```

6. Set env var for Vite build: `VITE_PAYWALL_DISABLED=true` in Render env or `.env.local`

7. Run typecheck: `pnpm --filter web typecheck`

## Success Criteria

- [ ] `QuotaUsageBanner` renders nothing when `VITE_PAYWALL_DISABLED=true`
- [ ] `QuotaBlockedView` renders nothing when `VITE_PAYWALL_DISABLED=true`
- [ ] `RenewalReminderBanner` renders nothing when `VITE_PAYWALL_DISABLED=true`
- [ ] `/plans` nav item absent from sidebar when `VITE_PAYWALL_DISABLED=true`
- [ ] All 4 components behave normally when flag is absent/false
- [ ] TypeScript compiles without errors

## Risk Assessment

- **Risk:** `VITE_` prefix missing — env var not exposed to Vite bundle
  - **Mitigation:** Vite only exposes vars prefixed `VITE_`; hook uses `import.meta.env` not `process.env`
- **Risk:** Frontend and backend flags out of sync (one set, one not)
  - **Mitigation:** Document both must be toggled together; mismatch = UI shows "unlimited" but no broken behavior (backend allows, banners still hidden)
