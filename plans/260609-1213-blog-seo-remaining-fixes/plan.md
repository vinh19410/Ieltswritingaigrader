---
title: "Blog SEO Remaining Fixes - Post Re-Audit"
description: "Fix remaining SEO gaps from re-audit: description lengths, tag page schema, homepage title, related posts, and ToC"
status: pending
priority: P2
branch: "main"
tags: ["blog", "seo", "astro"]
blockedBy: []
blocks: []
created: "2026-06-09T05:14:24.486Z"
createdBy: "ck:plan"
source: skill
---

# Blog SEO Remaining Fixes - Post Re-Audit

## Overview

Sau khi implement `260609-1150-blog-seo-audit-fixes`, re-audit nâng score 54→79/100. Plan này fix những items còn lại để đẩy lên ~88/100. Baseline: `plans/reports/seo-audit-260609-1207-blog-writebuddy-post-impl-report.md`.

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Quick Fixes](./phase-01-quick-fixes-description-title-tag-schema.md) | Pending | 20m |
| 2 | [Related Posts Internal Linking](./phase-02-related-posts-internal-linking.md) | Pending | 30m |
| 3 | [Table of Contents](./phase-03-table-of-contents.md) | Pending | 45m |

## Items Covered

| ID | Item | Phase |
|----|------|-------|
| N1 | Description post 1 quá dài (~175 chars) | 1 |
| N2 | Tag pages thiếu CollectionPage JSON-LD | 1 |
| L3 | Homepage title "Blog" lặp 2 lần | 1 |
| H6 | Không có related posts / internal linking | 2 |
| M8 | Không có Table of Contents | 3 |

## Files Changed

- `apps/blog/src/content/posts/4-tieu-chi-cham-diem-ielts-writing.mdx`
- `apps/blog/src/pages/tag/[tag].astro`
- `apps/blog/src/layouts/page-layout.astro`
- `apps/blog/src/pages/[slug].astro`
- `apps/blog/src/layouts/blog-post-layout.astro`

## Dependencies

Builds on: `plans/260609-1150-blog-seo-audit-fixes` (completed)
