---
phase: 1
title: "P0 Critical Fixes"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: P0 Critical Fixes

## Overview

Fix 4 critical issues that block Google Rich Results and break social sharing. All changes in `blog-post-layout.astro` and `base-layout.astro`.

## Requirements

- Functional: Article JSON-LD passes Google Rich Results Test
- Functional: Twitter/X unfurl cards render correctly on share
- Functional: Favicon discovered by all browsers
- Non-functional: No breaking changes to existing page structure

## Related Code Files

- Modify: `apps/blog/src/layouts/blog-post-layout.astro`
- Modify: `apps/blog/src/layouts/base-layout.astro`

## Implementation Steps

### 1. Fix `blog-post-layout.astro` — publisher logo + ImageObject

Replace the `<script type="application/ld+json">` block (lines 21–40):

```astro
<script type="application/ld+json" set:html={JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": title,
  "description": description,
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
```

### 2. Fix `base-layout.astro` — favicon links

Add after `<meta charset="UTF-8" />`:

```html
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/og-default.png" />
```

### 3. Fix `base-layout.astro` — Twitter Card meta tags

After the existing `<meta name="twitter:card" content="summary_large_image" />` line, add:

```html
<meta name="twitter:title" content={title} />
<meta name="twitter:description" content={description} />
<meta name="twitter:image" content={ogImageUrl} />
```

## Success Criteria

- [ ] JSON-LD `publisher.logo` present as ImageObject in page source
- [ ] JSON-LD `image` is ImageObject with `url`, `width`, `height` — not a plain string
- [ ] `<link rel="icon">` tags present in `<head>` for both ico and svg
- [ ] `twitter:title`, `twitter:description`, `twitter:image` present in `<head>`
- [ ] Build passes: `pnpm --filter blog build`

## Risk Assessment

- SVG as publisher.logo: Google Rich Results Test may warn (prefers PNG/JPEG). If it fails, create `public/logo-60.png` (60×60) and swap the URL. Low risk — fix is trivial.
- og-default.png dimensions assumed 1200×630. Verify with `identify public/og-default.png` (ImageMagick) before deploy if unsure.
