---
phase: 2
title: "Related Posts Internal Linking"
status: pending
effort: "30m"
dependencies: []
---

# Phase 2: Related Posts Internal Linking

## Overview

Thêm "Bài viết liên quan" section ở cuối mỗi bài post, pull 2-3 posts cùng tag (trừ bài hiện tại). Giải quyết H6 — currently cả 2 posts là islands không link nhau.

## Architecture

- Logic chạy ở build time trong `[slug].astro` (static site)
- Sort by tag overlap count, lấy top 2
- Fallback: nếu không có cùng tag, lấy 2 bài gần nhất theo `publishedAt`
- Component nhỏ inline trong `[slug].astro`, không tách file riêng (KISS — chỉ dùng ở 1 chỗ)

## Related Code Files

- Modify: `apps/blog/src/pages/[slug].astro`

## Implementation Steps

### 1. Fetch related posts trong getStaticPaths

Trong `[slug].astro`, sau khi có `post`, lấy tất cả posts khác:

```astro
---
import { getCollection, render } from 'astro:content'
import BlogPostLayout from '../layouts/blog-post-layout.astro'

export async function getStaticPaths() {
  const allPosts = await getCollection('posts', ({ data }) => !data.draft)
  return allPosts.map(post => {
    // related: posts sharing tags, sorted by overlap count, top 2
    const others = allPosts.filter(p => p.id !== post.id)
    const related = others
      .map(p => ({
        post: p,
        overlap: p.data.tags.filter(t => post.data.tags.includes(t)).length,
      }))
      .sort((a, b) => b.overlap - a.overlap || b.post.data.publishedAt.valueOf() - a.post.data.publishedAt.valueOf())
      .slice(0, 2)
      .map(r => r.post)
    return {
      params: { slug: post.id },
      props: { post, related },
    }
  })
}

const { post, related } = Astro.props
---
```

### 2. Render related posts section

Thêm vào cuối trong `<BlogPostLayout>`, sau `<Content />`:

```astro
{related.length > 0 && (
  <div class="not-prose mt-12 pt-8 border-t border-border">
    <h2 class="text-lg font-semibold text-foreground mb-4">Bài viết liên quan</h2>
    <ul class="space-y-3">
      {related.map(r => (
        <li>
          <a href={`/${r.id}`} class="group flex flex-col gap-1 p-4 rounded-lg border border-border hover:border-primary/50 transition-colors">
            <span class="font-medium text-foreground group-hover:text-primary transition-colors">{r.data.title}</span>
            <span class="text-sm text-muted-foreground">{r.data.description}</span>
          </a>
        </li>
      ))}
    </ul>
  </div>
)}
```

## Success Criteria

- [ ] Mỗi post hiển thị tối đa 2 related posts ở cuối
- [ ] Related posts được sort theo tag overlap
- [ ] Không hiển thị chính bài hiện tại trong danh sách
- [ ] Render đúng khi chỉ có 1 post khác (edge case với 2 posts hiện tại)
