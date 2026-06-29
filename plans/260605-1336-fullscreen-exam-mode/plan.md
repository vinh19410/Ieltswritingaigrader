---
title: "Fullscreen exam mode - move submit route"
description: "Move submit.$questionId from _app layout (sidebar) to _fullscreen layout for distraction-free writing"
status: pending
priority: P2
branch: "main"
tags: [ux, frontend]
blockedBy: []
blocks: []
created: "2026-06-05T06:37:12.895Z"
createdBy: "ck:plan"
source: skill
---

# Fullscreen exam mode - move submit route

## Overview

Move the essay submission page from `_app` layout (with sidebar) to `_fullscreen` layout (no sidebar, minimal header) so users have maximum focus and screen space when writing.

Key decisions:
- Reuse existing `_fullscreen.tsx` layout (header: Back → /questions + WriteBuddy badge)
- Strip QuotaUsageBanner and RecentAttemptsInline — only EssaySubmission + QuotaBlockedView remain
- Route already has its own auth check (useAuth redirect) — no layout-level auth needed

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Move route and strip UI](./phase-01-move-route-and-strip-ui.md) | Pending |
| 2 | [Update navigation links](./phase-02-update-navigation-links.md) | Pending |
| 3 | [Verify and test](./phase-03-verify-and-test.md) | Pending |

## Dependencies

None.
