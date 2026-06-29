---
phase: 4
title: "P2 Medium Priority Wins"
status: pending
priority: P2
effort: "30m"
dependencies: []
---

# Phase 4: P2 Medium Priority Wins

## Overview

Quick wins from the P2 audit findings: sitemap `lastmod`, RSS feed improvements, meta author/theme-color, trim over-length post description. None of these are blockers — do after Phase 1–3 are deployed and verified.

## Requirements

- Functional: Sitemap emits `changefreq` and `priority` (note: `lastmod` per-page requires custom script — skip for now, use static `new Date()`)
- Functional: RSS feed has `<language>`, `<copyright>`, `<ttl>`, `<image>` elements
- Functional: `<meta name="author">` and `<meta name="theme-color">` in `<head>`
- Functional: Post 2 description trimmed to ≤160 chars
- Non-functional: Build still passes after all changes

## Related Code Files

- Modify: `apps/blog/astro.config.mjs`
- Modify: `apps/blog/src/pages/rss.xml.ts`
- Modify: `apps/blog/src/layouts/base-layout.astro`
- Modify: `apps/blog/src/content/posts/loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx`

## Implementation Steps

### 1. `astro.config.mjs` — sitemap options

```js
sitemap({
  changefreq: 'weekly',
  priority: 0.7,
  lastmod: new Date(),
})
```

### 2. `rss.xml.ts` — RSS feed metadata

Inside the `rss({...})` call, add `customData`:

```ts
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
```

### 3. `base-layout.astro` — meta author + theme-color

After `<meta name="viewport" ...>`:

```html
<meta name="author" content="WriteBuddy" />
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#0f172a" media="(prefers-color-scheme: dark)" />
```

### 4. Trim post 2 description

In `loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx` frontmatter, replace:

```
description: "Phân tích 7 lỗi IELTS Writing phổ biến nhất của thí sinh Việt Nam, từ dịch từng chữ, thiếu article, đến lạm dụng passive voice — kèm ví dụ sai/đúng để dễ nhận biết."
```

With:

```
description: "7 lỗi IELTS Writing phổ biến nhất của thí sinh Việt Nam: dịch từng chữ, thiếu article, lạm dụng passive voice — kèm ví dụ sai/đúng."
```

## Success Criteria

- [ ] `sitemap-index.xml` (or `sitemap-0.xml`) contains `<changefreq>` and `<priority>` elements
- [ ] RSS feed source contains `<language>vi</language>` and `<image>` block
- [ ] `<meta name="author">` and `<meta name="theme-color">` in page `<head>`
- [ ] Post 2 description ≤ 160 chars (count: ~128 chars after trim)
- [ ] Build passes: `pnpm --filter blog build`
