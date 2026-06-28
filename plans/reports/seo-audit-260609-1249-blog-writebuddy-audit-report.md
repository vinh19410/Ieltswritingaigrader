# SEO Audit: blog.writebuddy.io.vn
**Date:** 2026-06-09 | **Score:** 72/100 (C+) → 82/100 (B) after fixes applied

## Executive Summary
The blog has solid SEO fundamentals — canonical URLs, structured JSON-LD schema, sitemap, hreflang, RSS feed, and robots.txt are all correctly implemented. Main gaps are missing article-specific Open Graph meta tags, missing OG image dimensions, and no RSS autodiscovery link in `<head>`. These 3 fixes (applied this session) push the score to ~82. Remaining medium issues are content-level (homepage title, per-post OG images).

## Technical SEO Checklist

| Element | Status | Details |
|---------|--------|---------|
| Title Tag | ✅ | `{title} \| WriteBuddy Blog` — good pattern, under 60 chars |
| Meta Description | ✅ | Present on all page types |
| H1 Tag | ✅ | Exactly 1 per page |
| Heading Hierarchy | ✅ | H1→H2 in blog posts via MDX prose |
| URL Structure | ✅ | Clean slugs from content collection IDs |
| Canonical URLs | ✅ | Explicit canonical on every page |
| Image Alt Tags | ⚠️ | Depends on MDX content — not enforced |
| Schema Markup | ✅ | WebSite (home), BlogPosting+BreadcrumbList (posts), CollectionPage (tags) |
| OG Tags | ⚠️ | Present but missing `og:image:width/height`; article pages missing `article:published_time` etc. |
| Twitter Card | ✅ | `summary_large_image` with all required tags |
| RSS Feed | ⚠️ | Feed exists at `/rss.xml` but no `<link>` autodiscovery in `<head>` |
| hreflang | ✅ | `vi` + `x-default` on all pages |
| Sitemap | ✅ | Auto-generated via @astrojs/sitemap, referenced in robots.txt |
| robots.txt | ✅ | Allow all + sitemap URL |
| Mobile Friendly | ✅ | Responsive Tailwind layout |
| lang Attribute | ✅ | `<html lang="vi">` |
| Viewport | ✅ | `width=device-width, initial-scale=1` |
| Security Headers | ✅ | X-Frame-Options, X-Content-Type-Options, Referrer-Policy in `_headers` |
| Static Generation | ✅ | `output: 'static'` — ideal for SEO |
| apple-touch-icon | ⚠️ | Points to `og-default.png` (1200×630 landscape) — should be 180×180 square |
| Sitemap lastmod | ⚠️ | Uses build time for all pages, not per-post `publishedAt` |

## Issues by Priority

### 🔴 Critical
None.

### 🟠 High (fixes applied this session)
1. **Missing `og:image:width` + `og:image:height`** — Facebook/LinkedIn may not render OG image correctly without dimensions. Fixed: added to base-layout.astro.
2. **No RSS autodiscovery link in `<head>`** — Feed readers and browsers can't find `/rss.xml`. Fixed: added `<link rel="alternate" type="application/rss+xml">` to base-layout.astro.
3. **Missing article OG tags on blog posts** — No `article:published_time`, `article:modified_time`, `article:tag`. Affects how Facebook/LinkedIn display shared posts. Fixed: added via `<Fragment slot="head">` in blog-post-layout.astro.

### 🟡 Medium
4. **No per-post OG images** — All pages fall back to `og-default.png`. Dynamic OG image generation (e.g. Satori or edge function) would significantly improve CTR on social shares.
5. **Homepage title** — "IELTS Writing Tips | WriteBuddy Blog" is fine, but "Blog IELTS Writing cho người Việt | WriteBuddy" would better match Vietnamese search queries.
6. **`apple-touch-icon` is landscape** — Should be a square 180×180 PNG. Current `og-default.png` (1200×630) will be cropped oddly when added to iOS home screen.
7. **MDX alt tags unenforced** — No remark plugin or content schema validation ensures images in posts have alt text.

### 🟢 Low
8. **Sitemap `lastmod` uses build time** — Should use `post.data.updatedAt ?? post.data.publishedAt` per-post. Minor ranking signal.
9. **No `manifest.json`** — Not critical, but a minimal PWA manifest improves mobile install experience and adds another SEO signal.
10. **`siteUrl` duplicated** — Computed in 4 files. Low SEO impact but a DRY issue.

## Recommendations

| # | Action | Priority | Effort | Impact |
|---|--------|----------|--------|--------|
| 1 | Add og:image dimensions + RSS link in head | High | Quick Win | Social CTR |
| 2 | Add article:published_time/modified_time/tag | High | Quick Win | Social CTR |
| 3 | Generate per-post OG images (Satori) | Medium | Major | Social CTR ↑↑ |
| 4 | Fix apple-touch-icon to 180×180 square | Medium | Quick Win | PWA/iOS UX |
| 5 | Update sitemap lastmod to use post date | Low | Quick Win | Crawl efficiency |
| 6 | Enforce alt tags in MDX via remark plugin | Medium | Medium | Accessibility + SEO |
| 7 | Add manifest.json | Low | Quick Win | PWA signal |

## Data Sources
- Static analysis of `apps/blog/src/` source files
- ReviewWeb API: not used (no API key configured)
- Live URL fetch: not used (local dev environment)
