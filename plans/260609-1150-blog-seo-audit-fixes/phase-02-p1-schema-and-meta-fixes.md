---
phase: 2
title: "P1 Schema and Meta Fixes"
status: pending
priority: P1
effort: "45m"
dependencies: [1]
---

# Phase 2: P1 Schema and Meta Fixes

## Overview

Upgrade Article → BlogPosting, add missing schema fields (`url`, `inLanguage`, `keywords`), add WebSite schema on homepage, add BreadcrumbList on post pages, and fill missing OG/meta tags. Depends on Phase 1 completing the base schema structure.

## Requirements

- Functional: `@type: BlogPosting` replaces `Article`
- Functional: `url`, `inLanguage`, `keywords` fields in post JSON-LD
- Functional: BreadcrumbList JSON-LD on post pages
- Functional: WebSite JSON-LD on homepage
- Functional: `og:site_name` present on all pages
- Functional: `tags` prop flows from `[slug].astro` → `BlogPostLayout` → JSON-LD

## Related Code Files

- Modify: `apps/blog/src/layouts/blog-post-layout.astro`
- Modify: `apps/blog/src/layouts/base-layout.astro`
- Modify: `apps/blog/src/pages/index.astro`
- Modify: `apps/blog/src/pages/[slug].astro`

## Implementation Steps

### 1. `blog-post-layout.astro` — add `tags` prop + upgrade schema

**Update Props interface** (add `tags`):

```astro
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
```

**Replace `@type: "Article"` with `"BlogPosting"`** and add missing fields:

```json
"@type": "BlogPosting",
"url": canonical,
"inLanguage": "vi",
"keywords": tags.join(", "),
```

**Add BreadcrumbList script** after the BlogPosting `<script>` block:

```astro
<script type="application/ld+json" set:html={JSON.stringify({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Blog IELTS Writing", "item": siteUrl },
    { "@type": "ListItem", "position": 2, "name": title }
  ]
})} />
```

### 2. `[slug].astro` — pass `tags` prop to BlogPostLayout

```astro
<BlogPostLayout
  title={post.data.title}
  description={post.data.description}
  ogImage={post.data.ogImage}
  canonicalUrl={canonical}
  publishedAt={post.data.publishedAt}
  updatedAt={post.data.updatedAt}
  tags={post.data.tags}
>
```

### 3. `base-layout.astro` — add `og:site_name`

After `<meta property="og:locale" content="vi_VN" />`:

```html
<meta property="og:site_name" content="WriteBuddy Blog" />
```

### 4. `index.astro` — add WebSite JSON-LD

Add inside `<PageLayout>` before the `<div class="mb-10">` or via a `<Fragment slot="head">` if PageLayout exposes one. If not, add directly in frontmatter using `<script>` tag before content:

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

> **Note:** Check if `PageLayout` or `BaseLayout` exposes a `head` slot. If yes, use it. If not, inject the `<script>` tag directly inside the component body — Astro will hoist it.

## Success Criteria

- [ ] Post page source contains `"@type":"BlogPosting"` (not `"Article"`)
- [ ] Post JSON-LD has `url`, `inLanguage`, `keywords` fields
- [ ] BreadcrumbList JSON-LD present on post pages
- [ ] WebSite JSON-LD present on homepage
- [ ] `og:site_name` present on all pages
- [ ] `[slug].astro` passes `tags` prop; keywords populate correctly for posts with tags
- [ ] Build passes: `pnpm --filter blog build`
