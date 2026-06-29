---
title: "Temporarily disable paywall — free access for all users"
description: "Add PAYWALL_DISABLED env flag to bypass quota/throttle enforcement and hide all upgrade UI. Fully reversible by removing 2 env vars + redeploy."
status: pending
priority: P2
branch: "develop"
tags: [paywall, quota, subscription, feature-flag]
blockedBy: []
blocks: []
created: "2026-06-28T07:38:45.765Z"
createdBy: "ck:plan"
source: skill
---

# Temporarily disable paywall — free access for all users

## Overview

Toggle paywall off via 2 env vars (`PAYWALL_DISABLED` + `VITE_PAYWALL_DISABLED`).  
Backend: `TierAwareQuotaGuard` short-circuits before any tier check.  
Frontend: new `usePaywallDisabled()` hook hides quota banners, blocked views, renewal reminders, and the `/plans` sidebar link.  
Rollback: unset env vars + redeploy (~2 min). No DB changes, no schema changes.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Backend bypass](./phase-01-backend-bypass.md) | Done |
| 2 | [Frontend UI cleanup](./phase-02-frontend-ui-cleanup.md) | Done |

## Acceptance Criteria

- [ ] Free users can submit essays without 429 errors
- [ ] No upgrade banner, upgrade CTA, or `/plans` nav link visible
- [ ] Removing `PAYWALL_DISABLED=true` + redeploy fully restores paywall
- [ ] `SubscriptionService`, `QuotaService`, `PaymentService` untouched
- [ ] TypeScript compiles clean, existing tests pass

## Dependencies

- Brainstorm report: `plans/reports/brainstorm-260628-1424-disable-paywall-temporarily-report.md`
- No cross-plan blockers
