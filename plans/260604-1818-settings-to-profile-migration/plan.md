---
title: "Settings to Profile Migration"
description: "Remove Settings from sidebar nav, rename route to /profile, integrate Clerk UserProfile component"
status: done
priority: P2
branch: "main"
tags: [ui, routing, clerk]
blockedBy: []
blocks: []
created: "2026-06-04T11:25:58.639Z"
createdBy: "ck:plan"
source: skill
---

# Settings to Profile Migration

## Overview

Migrate the Settings page to a Profile page accessible only from the account dropdown menu. The profile page combines Clerk's editable `<UserProfile />` component with the existing band score selects.

## Context

- Brainstorm report: `plans/reports/brainstorm-260604-1818-settings-to-profile-migration-report.md`
- Current settings route: `apps/web/src/routes/_app/settings.tsx`
- Sidebar nav: `apps/web/src/app/components/app-sidebar-menu.tsx`
- Account menu: `apps/web/src/app/components/account-menu.tsx`
- Section routes: `apps/web/src/app/app-section-routes.ts`

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Update navigation and route structure](./phase-01-update-navigation-and-route-structure.md) | Pending | 15m |
| 2 | [Build profile page with Clerk UserProfile](./phase-02-build-profile-page-with-clerk-userprofile.md) | Pending | 20m |

## Dependencies

No cross-plan dependencies.
