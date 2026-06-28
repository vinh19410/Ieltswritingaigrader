# SEO Audit: blog.writebuddy.io.vn
**Date:** 2026-06-09 | **Score:** 73/100 (C+) | **Source:** Static code analysis (site not publicly reachable)

---

## Executive Summary

Technical SEO foundations are solid — canonical URLs, OG/Twitter cards, hreflang, JSON-LD schemas, sitemap, robots.txt, RSS, and security headers are all correctly implemented. The primary risks are a live deployment gap (site unreachable externally), critically thin content (only 2 posts), and a trailing-slash inconsistency between post links and canonical URLs that could cause duplicate-content signals once indexed.

---

## Quick Stats

| Metric | Value | Status |
|--------|-------|--------|
| Published posts | 2 | ❌ |
| Unique tags | 5 | ⚠️ |
| Schema types | BlogPosting, BreadcrumbList, WebSite, CollectionPage | ✅ |
| Sitemap | Configured via @astrojs/sitemap | ✅ |
| RSS feed | /rss.xml | ✅ |
| Live / reachable | No (ECONNREFUSED) | ❌ |
| ReviewWeb API data | N/A (no API key configured) | — |

---

## Technical SEO Checklist

| Element | Status | Details |
|---------|--------|---------|
| Title tag | ✅ | `{title} \| WriteBuddy Blog` — all pages. Homepage: "IELTS Writing Tips \| WriteBuddy Blog" (39 chars) |
| Meta description | ✅ | Present on all pages, passed via props |
| H1 tag | ✅ | One H1 per page — homepage "Blog IELTS Writing", posts use `<h1>{title}` |
| Heading hierarchy | ✅ | H2s used for content sections; H3s inside posts |
| Canonical URL | ✅ | Injected via `<link rel="canonical">` in base-layout; computed from `Astro.site + pathname` |
| hreflang | ✅ | `vi` + `x-default` on all pages |
| OG tags | ✅ | og:title, og:description, og:image, og:url, og:type, og:locale (vi_VN), og:site_name |
| Twitter Card | ⚠️ | summary_large_image set; missing `twitter:site` and `twitter:creator` handles |
| Schema — BlogPosting | ✅ | headline, description, url, inLanguage, keywords, image (w/h), datePublished, dateModified, author, publisher, mainEntityOfPage |
| Schema — BreadcrumbList | ✅ | 2-item list on all post pages |
| Schema — WebSite | ✅ | Homepage only; missing `SearchAction` for Sitelinks Searchbox |
| Schema — CollectionPage | ✅ | Tag pages |
| Image alt tags | ⚠️ | No `<img>` tags found in templates; content MDX uses prose — alt coverage depends on author discipline |
| Per-post OG image | ❌ | Neither post sets `ogImage` frontmatter — both fall back to `/og-default.png` |
| robots.txt | ✅ | `Allow: /`, `Sitemap:` reference correct |
| Sitemap | ✅ | @astrojs/sitemap with weekly changefreq, priority 0.7 |
| RSS feed | ✅ | `/rss.xml` with title, pubDate, description, language, copyright |
| Favicon | ✅ | .ico + .svg + apple-touch-icon |
| apple-touch-icon | ⚠️ | Points to `og-default.png` (1200×630 landscape) — should be a square 180×180 PNG |
| Mobile / viewport | ✅ | `width=device-width, initial-scale=1` |
| lang attribute | ✅ | `<html lang="vi">` |
| Security headers | ✅ | X-Content-Type-Options, X-Frame-Options: DENY, Referrer-Policy, Permissions-Policy |
| Asset caching | ✅ | `Cache-Control: immutable` on `/_astro/*` |
| Trailing slash consistency | ❌ | index.astro links to `/${post.id}` (no slash); canonical in [slug].astro is `/${post.id}/` (with slash) — duplicate content risk |

---

## Issues by Priority

### 🔴 Critical

1. **Site not publicly reachable** — `https://blog.writebuddy.io.vn` returns ECONNREFUSED. Google cannot crawl or index anything until DNS/deployment is live. All SEO work is blocked until resolved.

2. **Trailing slash inconsistency** — Post list links: `href={`/${post.id}`}` (no trailing slash). Canonical URL: `` `${siteUrl}/${post.id}/` `` (trailing slash). Related-posts links in `[slug].astro` also use `/${r.id}` without slash. Once indexed, two URLs resolve to the same post — Google may split link equity. Fix: standardize on trailing slash in all `href` attributes, or configure Astro's `trailingSlash: 'always'`.

### 🟠 High

3. **Critically thin content (2 posts)** — Google's quality thresholds for topical authority require 10–20+ posts minimum for a niche blog to gain consistent ranking. At 2 posts, the site is unlikely to rank for competitive IELTS Writing queries. Priority: publish 2–3 posts per week targeting long-tail Vietnamese IELTS keywords.

4. **No per-post OG images** — Both posts use the generic `/og-default.png` fallback. Social shares (Facebook, Zalo, LinkedIn) show an identical generic image for every post — low CTR. Add `ogImage` to each post's frontmatter with a custom 1200×630 image.

### 🟡 Medium

5. **Homepage title/H1 mismatch** — Title tag: "IELTS Writing Tips | WriteBuddy Blog". H1: "Blog IELTS Writing". Inconsistent primary keyword framing. Align them: e.g., H1 = "Blog IELTS Writing cho người Việt", Title = "Blog IELTS Writing cho người Việt | WriteBuddy".

6. **Tag page descriptions are generic** — `Tổng hợp bài viết về ${tag}` is the same pattern for all tags. Not keyword-optimized and gives Google little differentiation signal. Write a unique description per tag.

7. **Missing `twitter:site` / `twitter:creator`** — Without these, Twitter/X card attribution doesn't link to the @WriteBuddy account. Add to `base-layout.astro`.

8. **No `updatedAt` in post frontmatter** — Both posts omit `updatedAt`. The `dateModified` in BlogPosting schema therefore equals `datePublished`. Google uses `dateModified` as a freshness signal; updating posts and setting `updatedAt` boosts re-crawl priority.

9. **No custom 404 page** — No `404.astro` found. Astro serves a generic error page. A branded 404 with navigation links reduces bounce on broken URLs.

10. **WebSite schema missing `SearchAction`** — Sitelinks Searchbox is triggered by `SearchAction` in the WebSite schema. Low priority now but worth adding once content volume grows.

### 🟢 Low

11. **apple-touch-icon** — `og-default.png` is 1200×630 (landscape). iOS expects a 180×180 square. Create a separate `apple-touch-icon.png`.

12. **Publisher logo dimensions** — `favicon.svg` declared as 60×60 for the schema publisher logo. Google recommends at least 112×112px for logos. Use a higher-resolution PNG for the schema logo property.

13. **RSS image uses SVG** — `<url>https://blog.writebuddy.io.vn/favicon.svg</url>` in RSS `<image>`. Several feed readers expect a PNG/JPG. Swap to `favicon.ico` or an explicit PNG.

14. **No reading time estimate** — Users of IELTS content typically want to know time investment. Easy to compute (`Math.ceil(wordCount / 200)` min) and improves UX/dwell time.

15. **No Google Search Console verification tag** — No `google-site-verification` meta or DNS TXT record visible. Required to access GSC data once site is live.

---

## Recommendations

| # | Action | Priority | Effort | Impact |
|---|--------|----------|--------|--------|
| 1 | Deploy site and verify DNS resolves | Critical | Quick Win | Unblocks all indexing |
| 2 | Fix trailing slash: add `trailingSlash: 'always'` in `astro.config.mjs` and update all `href` links | Critical | Quick Win | Eliminates duplicate-content risk |
| 3 | Publish 2–3 posts/week targeting long-tail Vietnamese IELTS queries | High | Ongoing | Core ranking driver |
| 4 | Generate per-post OG images (1200×630) and set `ogImage` in frontmatter | High | Medium | +CTR on social shares |
| 5 | Align homepage H1 and title tag on same primary keyword | Medium | Quick Win | Keyword consistency signal |
| 6 | Add `twitter:site` + `twitter:creator` to `base-layout.astro` | Medium | Quick Win | Twitter card attribution |
| 7 | Write unique descriptions for tag pages | Medium | Quick Win | Differentiated crawl signals |
| 8 | Set `updatedAt` when editing posts; use in `dateModified` | Medium | Quick Win | Freshness signal |
| 9 | Create `src/pages/404.astro` with navigation | Medium | Quick Win | Reduces bounce on broken URLs |
| 10 | Create square `apple-touch-icon.png` (180×180) | Low | Quick Win | iOS home-screen UX |
| 11 | Add `SearchAction` to WebSite schema | Low | Quick Win | Sitelinks Searchbox eligibility |
| 12 | Verify site in Google Search Console after deployment | High | Quick Win | Access to crawl + query data |

---

## Fix: Trailing Slash (Immediate)

**`astro.config.mjs`** — add one line:
```js
export default defineConfig({
  site: 'https://blog.writebuddy.io.vn',
  trailingSlash: 'always',          // ← add this
  integrations: [mdx(), sitemap(...)],
  ...
})
```

**`apps/blog/src/pages/index.astro`** — update post links:
```diff
- <a href={`/${post.id}`} class="block group">
+ <a href={`/${post.id}/`} class="block group">
```

**`apps/blog/src/layouts/blog-post-layout.astro`** — update related links:
```diff
- <a href={`/${r.id}`} class="group flex flex-col gap-1 ...">
+ <a href={`/${r.id}/`} class="group flex flex-col gap-1 ...">
```

---

## Fix: Twitter Handles

In `apps/blog/src/layouts/base-layout.astro`, after the existing Twitter tags:
```html
<meta name="twitter:site" content="@WriteBuddyVN" />
<meta name="twitter:creator" content="@WriteBuddyVN" />
```
*(Replace `@WriteBuddyVN` with the actual Twitter/X handle.)*

---

## Data Sources
- WebFetch analysis: No (ECONNREFUSED — site not reachable)
- ReviewWeb API: No (API key not configured)
- Source code analysis: Yes — `apps/blog/src/` layouts, pages, content, config
