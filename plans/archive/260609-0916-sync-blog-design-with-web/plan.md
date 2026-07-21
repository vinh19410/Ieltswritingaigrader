---
title: "Sync Blog Design with Web App"
description: "Fix blog theme tokens, add dark/light toggle matching web app, replace Google Fonts CDN with system font stack"
status: completed
priority: P2
branch: "main"
tags: ["blog", "design", "theme"]
blockedBy: []
blocks: []
created: "2026-06-09T02:16:47.362Z"
createdBy: "ck:plan"
source: skill
---

# Sync Blog Design with Web App

## Overview

Blog (`apps/blog`) có 3 vấn đề design so với web (`apps/web`):
1. Token màu sai — `--primary` copy nhầm sang `chart-1` value thay vì đúng primary dark value
2. Không có dark/light toggle — hardcode dark, web có toggle
3. Font khác — blog dùng Google Fonts CDN, web dùng system font

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Fix theme tokens and dark mode](./phase-01-fix-theme-tokens-and-dark-mode.md) | Pending | 30m |
| 2 | [Add dark/light toggle](./phase-02-add-dark-light-toggle.md) | Pending | 30m |
| 3 | [Fix font](./phase-03-fix-font.md) | Pending | 15m |

## Files Changed

- `apps/blog/src/styles/theme.css`
- `apps/blog/src/styles/global.css`
- `apps/blog/src/layouts/base-layout.astro`
- `apps/blog/src/components/site-header.astro`

## Dependencies

None — blog is standalone from web.
