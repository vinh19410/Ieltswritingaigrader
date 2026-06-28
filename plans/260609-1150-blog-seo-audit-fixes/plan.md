---
title: "Blog SEO Audit Fixes - P0 to P2"
description: "Fix critical SEO issues found in audit: JSON-LD schema, meta tags, tag archive pages, and medium-priority wins"
status: pending
priority: P1
branch: "main"
tags: ["blog", "seo", "schema", "astro"]
blockedBy: []
blocks: []
created: "2026-06-09T04:52:21.331Z"
createdBy: "ck:plan"
source: skill
---

# Blog SEO Audit Fixes - P0 to P2

## Overview

Fix SEO issues identified in audit at `plans/reports/seo-audit-260609-1144-blog-writebuddy-report.md`. Score hiện tại 54/100. Target: fix toàn bộ P0 + P1 items để unblock Google Rich Results, complete social sharing cards, và tăng topical authority signals.

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [P0 Critical Fixes](./phase-01-p0-critical-fixes.md) | Pending | 30m |
| 2 | [P1 Schema and Meta Fixes](./phase-02-p1-schema-and-meta-fixes.md) | Pending | 45m |
| 3 | [P1 Tag Archive Pages](./phase-03-p1-tag-archive-pages.md) | Pending | 30m |
| 4 | [P2 Medium Priority Wins](./phase-04-p2-medium-priority-wins.md) | Pending | 30m |

## Key Decisions

- **Phase 1 trước** — P0 fixes unblock Google Rich Results Test, cần pass trước khi submit GSC
- **Tags prop thread-through** — `[slug].astro` cần truyền `tags` xuống `BlogPostLayout` để JSON-LD `keywords` hoạt động
- **BlogPosting thay Article** — subtype cụ thể hơn, Google preferred cho blog content
- **Favicon SVG làm publisher.logo** — dùng tạm; nếu Rich Results Test reject thì tạo PNG 60x60

## Files Changed

- `apps/blog/src/layouts/blog-post-layout.astro` — phases 1, 2
- `apps/blog/src/layouts/base-layout.astro` — phases 1, 2, 4
- `apps/blog/src/pages/index.astro` — phase 2
- `apps/blog/src/pages/[slug].astro` — phase 2
- `apps/blog/src/pages/tag/[tag].astro` — phase 3 (new file)
- `apps/blog/astro.config.mjs` — phase 4
- `apps/blog/src/pages/rss.xml.ts` — phase 4
- `apps/blog/src/content/posts/*.mdx` — phase 4

## Audit Reference

`plans/reports/seo-audit-260609-1144-blog-writebuddy-report.md`
