---
phase: 3
title: "Web admin shell Usage + Feedback UI"
status: completed
priority: P1
effort: "6-8h"
dependencies: [2]
---

# Phase 3: Web admin shell Usage + Feedback UI

## Overview

Add a separate TanStack Router admin layout at `/admin/*` with Usage/Cost dashboard and Feedback inbox. Client gate uses `GET /admin/me`. Student shell and post-login defaults stay unchanged.

## Requirements

- Functional:
  - Route tree under `/_admin` (or `admin` path) with auth required
  - Admin gate: call `/admin/me`; 403 → redirect `/questions`
  - `/admin` — Usage/Cost: filters from/to/model, totals cards, stats table
  - `/admin/feedback` — paginated table: type, message (plain text), allowContact, path/locale/appVersion, createdAt, userId
  - Minimal admin shell nav (Usage | Feedback) + link back to student app
- Non-functional:
  - Reuse shadcn table/input/button patterns; functional ops console (not heavy enterprise chrome)
  - i18n: vi/en keys if project pattern requires; English labels acceptable if admin-only and consistent with internal tools — prefer existing i18n helpers when cheap
  - Never render feedback message as HTML
  - Do not add admin as primary item in student `AppSidebarMenu`

## Architecture

```text
routes/_admin.tsx          # auth + AuthTokenProvider + AdminGate + AdminShell
routes/_admin/index.tsx    # Usage/Cost
routes/_admin/feedback.tsx # Inbox

api-client:
  fetchAdminMe()
  fetchAdminUsageStats({ from?, to?, model? })
  fetchAdminFeedback({ page?, limit? })

query options under server-state-query-options or admin-local hooks
```

AdminGate pattern:

1. `useQuery` admin me
2. pending → null/spinner
3. error 403 → navigate `/questions`
4. success → render outlet

Usage filters:

- Date inputs as ISO date or datetime-local; convert to ISO strings matching API expectations (`usageStatsQuerySchema` uses datetime with offset optional — align with existing controller which accepts any `Date.parse`-able string)
- Model optional free text or select if models known; free text OK for v1

Feedback message cell:

```tsx
// plain text only
<p className="whitespace-pre-wrap break-words">{item.message}</p>
// NEVER dangerouslySetInnerHTML
```

## Related Code Files

- Create: `apps/web/src/routes/_admin.tsx`
- Create: `apps/web/src/routes/_admin/index.tsx`
- Create: `apps/web/src/routes/_admin/feedback.tsx`
- Create: `apps/web/src/app/admin-shell.tsx` (or under components)
- Create: `apps/web/src/app/components/admin-gate.tsx` (optional)
- Create: `apps/web/src/app/components/admin-usage-dashboard.tsx` (optional split if large)
- Create: `apps/web/src/app/components/admin-feedback-inbox.tsx` (optional)
- Modify: `apps/web/src/app/api-client.ts` — admin fetch helpers
- Modify: `apps/web/src/app/server-state-query-options.ts` — query options if pattern fits
- Modify: route tree generation if project auto-generates (`routeTree.gen.ts`) — run vite/tsr generate if required
- Do **not** modify student post-login in `routes/index.tsx`

## TDD steps

1. If pure helpers exist (ISO date range builder, pagination URL), unit-test those first
2. Contract-level types imported from packages — typecheck as gate
3. Avoid brittle full e2e unless harness already cheap; prefer component/unit where present
4. Manual smoke checklist in success criteria

## Implementation Steps

1. Add api-client admin methods (auth headers via existing token getter)
2. Scaffold `_admin` layout + gate + shell
3. Usage page with filters + totals + table
4. Feedback page with pagination controls + plain-text messages
5. Regenerate `apps/web/src/routeTree.gen.ts` (required — file is committed/codegen)
6. Ensure student sidebar unchanged; skip OnboardingGuard on admin layout
7. Optional: tiny footer/settings link for known admins only after me succeeds — **not required** if operators know URL `/admin`

## Success Criteria

- [ ] Non-admin visiting `/admin` redirected (or blocked) without student nav pollution
- [ ] Admin sees usage totals/table from API
- [ ] Admin sees feedback list; messages plain text
- [ ] Student default routes unchanged
- [ ] Typecheck web + contracts pass
- [ ] No XSS via HTML injection in message cell

## Risk Assessment

- **Risk:** OnboardingGuard / ProductDeviceGuard may block admin tablet-only rules — decide: reuse ProductDeviceGuard or skip for admin. **Recommendation:** reuse auth + token provider; skip onboarding gate for admin layout so operators are not blocked by incomplete student onboarding.
- **Risk:** Route codegen forgotten → runtime 404. **Mitigation:** run project route gen / typecheck.
- **Risk:** Large tables. **Mitigation:** server pagination only v1.
