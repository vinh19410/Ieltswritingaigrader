---
title: "Điều chỉnh pricing model cho MVP Vietnam market"
description: "Align pricing from USD placeholder ($9.99-$39.99) to VN market reality (59k-119k VND/mo). Add usage triggers, update UI, sync docs."
status: pending
priority: P1
branch: "main"
tags: [pricing, mvp, vietnam-market]
blockedBy: []
blocks: []
created: "2026-06-02T14:18:25.214Z"
createdBy: "ck:plan"
source: skill
---

# Điều chỉnh pricing model cho MVP Vietnam market

## Overview

Current pricing UI shows USD prices ($9.99/$19.99/$39.99) with features that don't exist yet. This plan realigns pricing to the VN market (59k-119k VND/mo), reduces tier count for MVP launch, updates quota constants, adds conversion triggers (usage nudges), and syncs marketing docs.

**Key decisions from pricing analysis:**
- Launch with Free + Student (59k) only. Pro tier (119k) opens post-Vietnamese-feedback feature.
- Annual plan 499k VND/year (~42k/mo) to compete with Writing9.
- Free tier: 3 gradings/day (down from current 10).
- B2B tiers removed from MVP UI — show "Coming Soon" or hide entirely.

## Current State

| Component | Current | Target |
|-----------|---------|--------|
| `SubscriptionPlans.tsx` | 3 B2C tiers ($9.99/$19.99/$39.99) + 3 B2B tiers | 2 B2C tiers (Free/Student) + Annual toggle |
| `quota.constants.ts` | `FREE_DAILY_GRADING_LIMIT = 10` | `FREE_DAILY_GRADING_LIMIT = 3` |
| Marketing docs | 79k-149k VND draft | 59k Student / 119k Pro (future) / 499k Annual |
| Usage nudge UI | None | Banner when hits 2/3 and 3/3 daily limit |

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Update pricing constants and tier config](./phase-01-update-pricing-constants-and-tier-config.md) | Pending | 1h |
| 2 | [Update SubscriptionPlans UI component](./phase-02-update-subscriptionplans-ui-component.md) | Pending | 2h |
| 3 | [Add usage limit nudge and upgrade triggers](./phase-03-add-usage-limit-nudge-and-upgrade-triggers.md) | Pending | 2h |
| 4 | [Update marketing docs and pricing page copy](./phase-04-update-marketing-docs-and-pricing-page-copy.md) | Pending | 1h |

## Dependencies

- No blockers — content/config change, not dependent on auth or payment integration.
- Phase 3 (nudge UI) depends on Phase 1 (quota constant update).
- Future payment integration plan will depend on this plan's tier definitions.

## Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|-----------|
| 3/day too restrictive for beta testers | Medium | Env var override, can bump to 5 quickly |
| Users confused by VND pricing without payment | Low | CTA says "Sắp ra mắt" until payment wired |
| Annual plan advertised but can't be purchased | Low | Show as "Sắp ra mắt" badge |
