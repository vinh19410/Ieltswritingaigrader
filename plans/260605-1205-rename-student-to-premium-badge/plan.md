---
title: "Rename Student to Premium + Gradient Badge"
description: "Rename tier ID 'student' → 'premium' across contracts, API, DB, and all frontend references. Add purple-to-blue gradient badge next to user name in sidebar trigger for active subscribers."
status: pending
priority: P1
branch: "main"
tags: [subscription, ui, branding, migration]
blockedBy: []
blocks: [260604-1942-sepay-payment-integration]
created: "2026-06-05T05:11:13.638Z"
createdBy: "ck:plan"
source: skill
---

# Rename Student to Premium + Gradient Badge

## Overview

Rename the paid tier from "Student" to "Premium" system-wide (type IDs, constants, DB records, UI labels). Add a gradient badge (purple→blue) next to user name in the sidebar AccountMenu trigger, visible only for active subscribers.

## Context

- Brainstorm report: `plans/reports/brainstorm-260605-1205-rename-student-to-premium-badge-report.md`
- Existing payment plan references "student" tier: must update `260604-1942-sepay-payment-integration` plan after this completes

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Contracts Rename](./phase-01-contracts-rename.md) | Pending | 15min |
| 2 | [API Update + DB Migration](./phase-02-api-update-db-migration.md) | Pending | 30min |
| 3 | [Web UI Rename + Badge](./phase-03-web-ui-rename-badge.md) | Pending | 30min |
| 4 | [Verification](./phase-04-verification.md) | Pending | 15min |

## Dependencies

- Blocks `260604-1942-sepay-payment-integration` — that plan references `tier: 'student'` in order creation; must update after this plan completes.

## Key Decisions

- Full rename: tier ID changes from `'student'` → `'premium'` everywhere
- DB migration: **run BEFORE deploying code** to prevent paying users hitting free-tier limits
- Migration covers: `users`, `subscriptions`, `orders`, `throttle_config` collections + `transactions` (if tier field exists)
- Badge: Tailwind gradient classes on inline span, conditional on active subscription
- Deploy: atomic monorepo deploy after migration completes
- docs/: include "Student" → "Premium" rename in Phase 4

## Validation Log

### Verification Results
- Claims checked: 12
- Verified: 8 | Failed: 4 | Unverified: 0
- Tier: Standard (4 phases)
- Failures resolved:
  - `apps/api/src/throttle/tier-aware-quota.guard.ts:32` → added to Phase 2
  - `apps/api/src/throttle-config/throttle-config.service.ts:14,43,61` → added to Phase 2
  - `apps/web/src/app/components/checkout-success-view.tsx:16` → added to Phase 3
  - `apps/web/src/routes/_fullscreen/checkout.tsx:18,39` → added to Phase 3
  - `throttle_config` collection → added to migration script in Phase 2

### Interview (Session 1)
| # | Question | Decision |
|---|----------|----------|
| 1 | throttle_config `plan: 'student'` rename? | Rename to 'premium' — full consistency |
| 2 | checkout.tsx default tier backward compat? | Just rename, no backward compat needed |
| 3 | Pro tier feature text 'Tất cả tính năng Student'? | Rename to 'Premium' for consistency |

### Whole-Plan Consistency Sweep
- All phase files updated with missing files from verification
- Migration script includes `throttle_config` collection
- No stale terms or contradictions remain
- Plan ready for implementation

## Red Team Review

### Session — 2026-06-05
**Findings:** 11 total (10 accepted, 1 rejected)
**Severity breakdown:** 2 Critical, 3 High, 5 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Email templates missing from plan | Critical | Accept | Phase 2 |
| 2 | Deploy-then-migrate causes paying users to hit free-tier limits | Critical | Accept | Phase 2 Risk Assessment + Key Decisions |
| 3 | `PRICING_TIERS.student` property access not in plan | High | Accept | Phase 3 step 5 |
| 4 | subscription-status-card.tsx: plan names 1 of 5 occurrences | High | Accept | Phase 3 step 4 |
| 5 | Phase 4 grep doesn't scan `apps/api/` for unquoted "Student" | High | Accept | Phase 4 step 2 |
| 6 | `transactions` collection tier field unverified | High | Accept | Phase 2 migration script |
| 7 | checkout.tsx line 39 hardcodes tier instead of dynamic variable | Medium | Accept | Phase 3 step 9 |
| 8 | Phase 1 uses `--noEmit` — dist/ stays stale | Medium | Accept | Phase 1 step 4 |
| 9 | docs/ has 21 "Student" references not in scope | Medium | Accept | Phase 4 step 3 |
| 10 | app-sidebar-menu.tsx is a no-op (no "Student" text) | Medium | Accept | Phase 3 related files |
| 11 | Migration script lacks `process.exit(1)` | Medium | Reject | N/A — low-traffic one-time script |

### Whole-Plan Consistency Sweep
- Phase 2 effort updated: 30min → 45min (email templates + migration-first approach added)
- Phase 4 effort updated: 15min → 20min (docs rename + expanded grep + DB sanity checks)
- Key Decisions updated: deploy order clarified as migration-first
- No contradictions remain across all phase files

