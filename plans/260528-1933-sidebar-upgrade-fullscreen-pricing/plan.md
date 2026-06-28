---
title: "Sidebar upgrade button and full-screen pricing page"
description: "Add Upgrade to Pro CTA in sidebar footer, remove Plans nav item, move pricing to full-screen layout without sidebar"
status: done
priority: P2
branch: "main"
tags: [web, ui, pricing]
blockedBy: []
blocks: []
created: "2026-05-28T13:08:20.522Z"
createdBy: "ck:plan"
source: skill
---

# Sidebar upgrade button and full-screen pricing page

## Overview

Match updated Figma design: redesign sidebar footer with "Upgrade to Pro" gradient button + user stats, remove "Plans" nav item, and move the pricing/plans page to a full-screen layout group (no sidebar, content fills viewport).

Reference: `Ieltswritingaigraderfigma/src/app/App.tsx` lines 141-188 (sidebar footer design) and the `SubscriptionPlans` component with `onBack` prop.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Update sidebar with upgrade CTA and user stats](./phase-01-update-sidebar-with-upgrade-cta-and-user-stats.md) | Done |
| 2 | [Move plans route to full-screen layout](./phase-02-move-plans-route-to-full-screen-layout.md) | Done |

## Dependencies

None — self-contained UI feature.
