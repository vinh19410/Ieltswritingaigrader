# SEO Audit — blog.writebuddy.io.vn
**Date:** 2026-06-09 | **Auditor:** SEO Specialist  
**Site:** https://blog.writebuddy.io.vn | **Framework:** Astro 5 static, MDX, @astrojs/sitemap  
**Locale:** Vietnamese (vi_VN) | **Posts:** 2 published

---

## Executive Summary

**Score: 54 / 100**

The blog has a solid technical foundation (canonical URLs, hreflang, sitemap, RSS, JSON-LD present) but has several critical gaps in structured data completeness that block Google Rich Results, and missing meta tags that hurt social sharing. Content depth and internal linking are also underdeveloped for the competitive IELTS niche.

**Top 3 Priorities:**
1. Fix Article/BlogPosting JSON-LD — publisher logo + ImageObject required for Google rich snippets
2. Complete Twitter Card meta tags — currently only `twitter:card` is set, rest missing
3. Create tag archive pages — topical authority is fragmented without `/tag/[tag]` routes

---

## P0 — Critical (Fix Now)

### C1: Publisher missing `logo` in Article JSON-LD
**File:** `src/layouts/blog-post-layout.astro:29`  
Google's Rich Results Test rejects Article schema when `publisher.logo` is absent. Without this, Google won't show article rich snippets.

**Fix:**
```json
"publisher": {
  "@type": "Organization",
  "name": "WriteBuddy",
  "url": "https://writebuddy.io.vn",
  "logo": {
    "@type": "ImageObject",
    "url": "https://blog.writebuddy.io.vn/favicon.svg",
    "width": 60,
    "height": 60
  }
}
```

### C2: Article JSON-LD `image` must be ImageObject, not string
**File:** `src/layouts/blog-post-layout.astro:27`  
Google requires `image` as an `ImageObject` with `url`, `width`, `height` for rich results.

**Fix:**
```json
"image": {
  "@type": "ImageObject",
  "url": "https://blog.writebuddy.io.vn/og-default.png",
  "width": 1200,
  "height": 630
}
```
Use actual OG image dimensions. If `ogImage` prop is the URL, wrap it server-side.

### C3: No `<link rel="icon">` in `<head>`
**File:** `src/layouts/base-layout.astro`  
Favicon files exist in `public/` (favicon.ico, favicon.svg) but no `<link>` tags in the HTML head. Browsers won't auto-discover without them in all cases.

**Fix — add to `base-layout.astro` head:**
```html
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/og-default.png" />
```

### C4: Twitter Card incomplete — only `twitter:card` present
**File:** `src/layouts/base-layout.astro`  
`twitter:title`, `twitter:description`, and `twitter:image` are absent. Twitter/X will fail to render proper unfurl cards on share.

**Fix — add to head:**
```html
<meta name="twitter:title" content={title} />
<meta name="twitter:description" content={description} />
<meta name="twitter:image" content={ogImageUrl} />
```

---

## P1 — High Priority (Fix This Week)

### H1: Use `BlogPosting` not `Article` schema type
**File:** `src/layouts/blog-post-layout.astro:22`  
`BlogPosting` is a subtype of `Article` and more specific — preferred by Google for blog content.

**Fix:** `"@type": "BlogPosting"`

### H2: Article JSON-LD missing `url`, `inLanguage`, `keywords`
**File:** `src/layouts/blog-post-layout.astro`  
- `url` is a required field per schema.org spec
- `inLanguage` helps Google understand language context
- `keywords` (from post tags) improves topical relevance signals

**Fix — add to schema object:**
```json
"url": canonical,
"inLanguage": "vi",
"keywords": tags.join(", ")
```
Pass `tags` as a prop from `[slug].astro`.

### H3: No `WebSite` JSON-LD on homepage
**File:** `src/pages/index.astro`  
Homepage lacks schema. A `WebSite` schema with `SearchAction` enables Google Sitelinks Searchbox.

**Fix — add to `src/pages/index.astro`:**
```astro
<script type="application/ld+json" set:html={JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "name": "WriteBuddy Blog",
  "url": "https://blog.writebuddy.io.vn",
  "description": "Hướng dẫn IELTS Writing cho người Việt",
  "inLanguage": "vi",
  "publisher": {
    "@type": "Organization",
    "name": "WriteBuddy",
    "url": "https://writebuddy.io.vn"
  }
})} />
```

### H4: Missing `BreadcrumbList` schema on post pages
**File:** `src/layouts/blog-post-layout.astro`  
No breadcrumb structured data. Google uses this for SERP path display.

**Fix — add alongside Article schema:**
```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Blog", "item": "https://blog.writebuddy.io.vn" },
    { "@type": "ListItem", "position": 2, "name": "{post title}" }
  ]
}
```

### H5: No tag archive pages
**Content:** Both posts have tags (e.g. "IELTS Writing", "Band Score") but no `/tag/[tag]` route exists.  
Tag pages build topical authority clusters. "IELTS Writing" appears in every post — a tag page would aggregate and rank.

**Fix:** Create `src/pages/tag/[tag].astro` with `getStaticPaths` from all post tags.

### H6: No internal linking between posts
Both posts are islands with no links to each other or to the main app (writebuddy.io.vn). Internal links distribute PageRank and help crawlers discover content.

**Fix:** Add "Bài viết liên quan" section at bottom of each post pulling 2-3 related posts by tag. Consider adding cross-link in `CtaBanner` component.

### H7: Missing `og:site_name`
**File:** `src/layouts/base-layout.astro`

**Fix:**
```html
<meta property="og:site_name" content="WriteBuddy Blog" />
```

---

## P2 — Medium Priority (Fix This Month)

### M1: Sitemap missing `<lastmod>`, `<changefreq>`, `<priority>`
**File:** `astro.config.mjs`  
Default `@astrojs/sitemap` omits these. Googlebot technically ignores `changefreq`/`priority` but `lastmod` with real dates is a freshness signal.

**Fix:**
```js
sitemap({
  customPages: [],
  changefreq: 'weekly',
  priority: 0.7,
  lastmod: new Date(),
})
```
For per-page `lastmod` matching `updatedAt`, a custom sitemap script is needed.

### M2: No `updatedAt` set on any post
Both posts have `updatedAt?: Date` in schema but neither frontmatter sets it. Google uses `dateModified` for freshness ranking.

**Fix:** Add `updatedAt` to frontmatter when a post is revised. Enforce in content schema validation.

### M3: RSS feed incomplete
**File:** `src/pages/rss.xml.ts`  
Missing: `<image>` (feed icon shown in RSS readers), `<copyright>`, `<ttl>`.

**Fix:**
```ts
return rss({
  // ...existing...
  customData: `
    <language>vi</language>
    <copyright>© ${new Date().getFullYear()} WriteBuddy</copyright>
    <ttl>60</ttl>
    <image>
      <url>https://blog.writebuddy.io.vn/favicon.svg</url>
      <title>WriteBuddy Blog</title>
      <link>https://blog.writebuddy.io.vn</link>
    </image>
  `,
})
```

### M4: No FAQ schema
Both posts have implicit Q&A structure (lỗi X → cách sửa, tiêu chí Y → giải thích). Wrapping these in `FAQPage` schema can trigger FAQ rich results in SERPs.

**Fix:** Add optional `faq` array to content schema and render `FAQPage` JSON-LD if present.

### M5: Post 2 description slightly over optimal length
**File:** `loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx`  
Description is 179 chars. Google truncates at ~155-160. Trim by ~20 chars.

**Current:** "Phân tích 7 lỗi IELTS Writing phổ biến nhất của thí sinh Việt Nam, từ dịch từng chữ, thiếu article, đến lạm dụng passive voice — kèm ví dụ sai/đúng để dễ nhận biết."  
**Suggested:** "7 lỗi IELTS Writing phổ biến nhất của thí sinh Việt Nam: dịch từng chữ, thiếu article, lạm dụng passive voice — kèm ví dụ sai/đúng."

### M6: No `<meta name="author">`
**File:** `src/layouts/base-layout.astro`

**Fix:**
```html
<meta name="author" content="WriteBuddy" />
```

### M7: No `<meta name="theme-color">` for mobile browsers
**Fix:**
```html
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#0f172a" media="(prefers-color-scheme: dark)" />
```

### M8: No Table of Contents on long posts
Both posts are 500-800 words with multiple H2 sections. A ToC improves UX and dwell time, and anchors allow Google to show jump links in SERPs.

---

## P3 — Low Priority / Quick Wins

### L1: No `<meta name="robots" content="index, follow">` explicitly
Not strictly needed (default is index/follow) but explicit declaration is a hygiene best practice.

### L2: hreflang pointing same URL for both `vi` and `x-default`
**File:** `src/layouts/base-layout.astro`  
Both `hreflang="vi"` and `hreflang="x-default"` point to the same canonical. This is correct for a single-language site. No change needed.

### L3: Homepage `<title>` pattern
Currently: `Blog IELTS Writing | WriteBuddy Blog` — brand appears twice ("Blog" twice).  
Consider: `Blog IELTS Writing — Tips Cho Người Việt | WriteBuddy`

### L4: No `preconnect` hints
If Google Fonts or any external resource is ever added, add `<link rel="preconnect">`. Currently no external resources, so low priority.

### L5: Per-post OG images absent
Both posts fall back to `og-default.png`. Per-post OG images with post title embedded significantly improve CTR on social shares. Can use Satori/Canvas in Astro for automated generation.

---

## Content Opportunities

### CO1: Band Score guide pages (high volume)
"IELTS Writing band 7", "cách đạt band 6.5 IELTS Writing" → high-intent queries. Create dedicated pages per band (6.0, 6.5, 7.0, 7.5).

### CO2: Task 1 vs Task 2 content split
Currently posts are Task 2-heavy. Task 1 (bar charts, line graphs, maps, process diagrams) has distinct vocabulary and strategies — separate post series.

### CO3: Programmatic SEO — writing topic pages
IELTS Task 2 has ~30 common topic categories (environment, technology, education, etc.). A template page per topic ("IELTS Writing Task 2 — Chủ đề Môi trường") can capture long-tail search at scale.

### CO4: Sample answer pages
"IELTS Writing Task 2 band 8 sample" is high-intent. Publish scored sample essays with AI analysis — ties directly into WriteBuddy product CTAs.

### CO5: Glossary / terminology page
"coherence là gì", "lexical resource là gì" — educational queries with low competition. One glossary page targeting all 4 criteria terms.

---

## Corrected `blog-post-layout.astro` JSON-LD (full)

```astro
---
// add tags to Props interface
interface Props {
  title: string
  description: string
  ogImage?: string
  canonicalUrl?: string
  publishedAt: Date
  updatedAt?: Date
  tags?: string[]
}
const { title, description, ogImage, canonicalUrl, publishedAt, updatedAt, tags = [] } = Astro.props
const siteUrl = Astro.site?.toString().replace(/\/$/, '') ?? 'https://blog.writebuddy.io.vn'
const canonical = canonicalUrl ?? `${siteUrl}${Astro.url.pathname}`
const ogImageUrl = ogImage ?? `${siteUrl}/og-default.png`
---
<BaseLayout ...>
  <!-- BlogPosting schema -->
  <script type="application/ld+json" set:html={JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": title,
    "description": description,
    "url": canonical,
    "inLanguage": "vi",
    "keywords": tags.join(", "),
    "image": {
      "@type": "ImageObject",
      "url": ogImageUrl,
      "width": 1200,
      "height": 630
    },
    "datePublished": publishedAt.toISOString(),
    "dateModified": (updatedAt ?? publishedAt).toISOString(),
    "author": {
      "@type": "Organization",
      "name": "WriteBuddy",
      "url": "https://writebuddy.io.vn"
    },
    "publisher": {
      "@type": "Organization",
      "name": "WriteBuddy",
      "url": "https://writebuddy.io.vn",
      "logo": {
        "@type": "ImageObject",
        "url": "https://blog.writebuddy.io.vn/favicon.svg",
        "width": 60,
        "height": 60
      }
    },
    "mainEntityOfPage": canonical
  })} />
  <!-- BreadcrumbList schema -->
  <script type="application/ld+json" set:html={JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Blog IELTS Writing", "item": siteUrl },
      { "@type": "ListItem", "position": 2, "name": title }
    ]
  })} />
  ...
</BaseLayout>
```

Also update `[slug].astro` to pass `tags={post.data.tags}` to `BlogPostLayout`.

---

## Unresolved Questions

1. **OG image dimensions** — `og-default.png` dimensions not verified; fix C2 requires confirming actual width/height.
2. **Favicon SVG suitability for publisher logo** — Google prefers a square PNG/JPEG for `publisher.logo`; check if SVG is accepted by Rich Results Test.
3. **Main app (writebuddy.io.vn) SEO coordination** — blog and app are on different subdomains; cross-linking strategy and whether to consolidate under one domain (blog.writebuddy.io.vn vs writebuddy.io.vn/blog) not decided.
4. **Google Search Console** — not yet verified whether blog property is set up; GSC data would validate which queries are already driving impressions.
5. **Per-post OG image generation** — whether to implement automated Satori-based generation or manual per-post images is a product decision.
