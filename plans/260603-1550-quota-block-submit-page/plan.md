---
title: "Quota Block Submit Page"
description: "Block free users from writing essay when daily quota is exhausted. Show full-page CTA instead of form."
status: pending
priority: P2
branch: "main"
tags: [quota, ux, cta]
blockedBy: []
blocks: []
created: "2026-06-03T09:02:40.944Z"
createdBy: "ck:plan"
source: skill
---

# Quota Block Submit Page

## Overview

Free users (3 lượt/ngày) currently can navigate to `/submit/:questionId`, write an essay, then get blocked on submit with a toast error. This plan adds a route-level guard that renders a `QuotaBlockedView` instead of the essay form when quota is exhausted — preventing wasted effort.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Create QuotaBlockedView component](./phase-01-create-quotablockedview-component.md) | Pending |
| 2 | [Integrate guard into submit route](./phase-02-integrate-guard-into-submit-route.md) | Pending |

## Key Decisions

- **Block level**: Full-page replacement (not overlay/modal)
- **CTA target**: Links to `/plans` page
- **Quota freshness**: Force refetch (staleTime: 0) on every submit route navigation
- **Scope**: Only submit page affected; `/questions` page unchanged

## Dependencies

- Existing `quotaQueryOptions()` in `server-state-query-options.ts`
- Existing `QuotaInfo` type from `api-client.ts`
- Existing UI primitives: Button, Card from shadcn/ui
