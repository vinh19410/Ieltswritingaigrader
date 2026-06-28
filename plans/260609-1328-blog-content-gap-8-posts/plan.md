---
title: "Blog Content Gap: 8 P0 Vietnamese Posts"
description: "Produce 8 Vietnamese MDX blog posts to close critical content gaps vs ZIM/PrepEdu/Writing9"
status: pending
priority: P1
branch: "main"
tags: ["blog", "content", "seo", "vietnamese"]
blockedBy: []
blocks: []
created: "2026-06-09T06:29:00.171Z"
createdBy: "ck:plan"
source: skill
---

# Blog Content Gap: 8 P0 Vietnamese Posts

## Overview

WriteBuddy has 2 blog posts. ZIM/PrepEdu/Writing9 have hundreds. This plan produces 8 high-priority Vietnamese MDX posts to capture SEO traffic across the three critical gap clusters: sample essays, Task 1 content, and study roadmaps. Each post contains a natural WriteBuddy product CTA.

Gap analysis source: `plans/reports/content-gap-260609-1318-writebuddy-vs-competitors-report.md`

## Phases

| Phase | Name | Status | Posts |
|-------|------|--------|-------|
| 1 | [Foundation Content (4 posts)](./phase-01-phase-1-foundation-content-4-posts.md) | Pending | real-test compilation, sample essay demo, Task 1 guide, study roadmap |
| 2 | [Supporting Content (4 posts)](./phase-02-phase-2-supporting-content-4-posts.md) | Pending | vocab list, question types, band descriptors, AI tool comparison |

## Output Location

`apps/blog/src/content/posts/` — all files MDX, Vietnamese, kebab-case slugs (no diacritics)

## Content Standards

- 800–1500 words per post
- Frontmatter: `title`, `description`, `publishedAt`, `tags`, `draft: false`
- Import `CtaBanner` from `../../components/cta-banner.astro`
- Keyword in title + first 100 words + meta description
- Structure: intro → main sections (2–3 H2s) → tips → `<CtaBanner />`

## Dependencies

- Phase 2 does not block on Phase 1 — can be written in parallel
