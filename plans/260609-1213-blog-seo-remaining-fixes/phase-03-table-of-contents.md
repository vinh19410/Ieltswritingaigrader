---
phase: 3
title: "Table of Contents"
status: pending
effort: "45m"
dependencies: [2]
---

# Phase 3: Table of Contents

## Overview

Thêm ToC tự động cho bài viết dài. Cải thiện UX (dwell time) và cho phép Google hiển thị jump links trong SERPs. Dùng Astro's rehype pipeline để extract headings.

## Architecture

**Approach:** Dùng `remark-toc` hoặc extract headings thủ công từ rendered content.

Astro MDX đã có rehype pipeline. Options:
1. **`remark-toc`** — tự động insert ToC vào nội dung tại `## Table of Contents` placeholder. Đơn giản nhất nhưng inject vào content, khó style riêng.
2. **Custom headings extraction** — Trong `[slug].astro`, dùng `render()` để lấy `headings` array từ Astro content collection. Astro trả về `headings: { depth, slug, text }[]`. Render ToC riêng ngoài prose. **Preferred — clean separation.**

## Related Code Files

- Modify: `apps/blog/src/layouts/blog-post-layout.astro`
- Modify: `apps/blog/src/pages/[slug].astro`

## Implementation Steps

### 1. Pass headings prop từ [slug].astro

`render(post)` trả về `{ Content, headings }`. Truyền xuống layout:

```astro
const { Content, headings } = await render(post)
```

Cập nhật `BlogPostLayout` props interface:
```ts
interface Props {
  // ...existing
  headings?: { depth: number; slug: string; text: string }[]
}
```

Truyền vào layout:
```astro
<BlogPostLayout
  ...existingProps
  headings={headings}
>
```

### 2. Render ToC trong blog-post-layout.astro

Chỉ hiện ToC khi có ≥3 H2 headings (bài ngắn không cần):

```astro
const { ..., headings = [] } = Astro.props
const tocItems = headings.filter(h => h.depth === 2)
```

Thêm vào trước `<article>` tag:

```astro
{tocItems.length >= 3 && (
  <nav aria-label="Mục lục" class="not-prose mb-8 p-4 rounded-lg border border-border bg-muted/30">
    <p class="text-sm font-semibold text-foreground mb-3">Mục lục</p>
    <ol class="space-y-1">
      {tocItems.map((item, i) => (
        <li>
          <a
            href={`#${item.slug}`}
            class="text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            {i + 1}. {item.text}
          </a>
        </li>
      ))}
    </ol>
  </nav>
)}
```

### 3. Verify anchor IDs trong rendered HTML

Astro MDX tự thêm `id` attributes vào headings khi dùng `rehype-slug` (đã bundled). Kiểm tra bằng `pnpm build` và inspect output HTML — heading `## Lỗi 1: ...` phải có `id="lỗi-1-..."`.

Nếu không có ID, thêm vào `astro.config.mjs`:
```js
import rehypeSlug from 'rehype-slug'
// trong defineConfig:
markdown: { rehypePlugins: [rehypeSlug] }
```

## Success Criteria

- [ ] ToC hiển thị trên bài có ≥3 H2 headings
- [ ] Không hiển thị ToC trên bài có <3 H2 (nếu có bài ngắn sau này)
- [ ] Anchor links `#slug` scroll đúng tới heading
- [ ] Build không có lỗi TypeScript
