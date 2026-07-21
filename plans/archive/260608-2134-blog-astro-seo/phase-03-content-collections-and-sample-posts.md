---
phase: 3
title: "Content Collections and Sample Posts"
status: completed
effort: "2h"
dependencies: [2]
---

# Phase 3: Content Collections and Sample Posts

## Overview

Thiết lập Astro Content Collections với schema TypeScript cho blog posts. Tạo 2 bài mẫu tiếng Việt nhắm các từ khóa IELTS writing Vietnam.

## Requirements

- Functional: Route `/` list bài viết, `/[slug]` render bài chi tiết
- Non-functional: Schema validation tại build time, slug URL thân thiện SEO

## Architecture

```
apps/blog/src/
├── content/
│   ├── config.ts           # Zod schema cho blog collection
│   └── posts/
│       ├── 4-tieu-chi-cham-diem-ielts-writing.mdx
│       └── loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx
├── pages/
│   ├── index.astro         # Danh sách bài viết
│   └── [slug].astro        # Dynamic route cho từng bài
```

## Related Code Files

- Create: `apps/blog/src/content/config.ts`
- Create: `apps/blog/src/content/posts/4-tieu-chi-cham-diem-ielts-writing.mdx`
- Create: `apps/blog/src/content/posts/loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx`
- Create: `apps/blog/src/pages/index.astro`
- Create: `apps/blog/src/pages/[slug].astro`

## Implementation Steps

1. **Content Collection schema** (`src/content/config.ts`):
   ```ts
   import { defineCollection, z } from 'astro:content'

   const posts = defineCollection({
     type: 'content',
     schema: z.object({
       title: z.string(),
       description: z.string(),
       publishedAt: z.date(),
       updatedAt: z.date().optional(),
       tags: z.array(z.string()).default([]),
       ogImage: z.string().optional(),
       draft: z.boolean().default(false),
     }),
   })

   export const collections = { posts }
   ```

2. **Index page** (`src/pages/index.astro`) — list tất cả posts, sort by publishedAt desc:
   ```astro
   ---
   import { getCollection } from 'astro:content'
   import PageLayout from '../layouts/page-layout.astro'

   const posts = (await getCollection('posts', ({ data }) => !data.draft))
     .sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf())
   ---
   <PageLayout title="Blog IELTS Writing" description="...">
     <ul>
       {posts.map(post => (
         <li>
           <a href={`/${post.slug}`}>{post.data.title}</a>
           <p>{post.data.description}</p>
         </li>
       ))}
     </ul>
   </PageLayout>
   ```

3. **Dynamic route** (`src/pages/[slug].astro`):
   ```astro
   ---
   import { getCollection, getEntry } from 'astro:content'
   import BlogPostLayout from '../layouts/blog-post-layout.astro'

   export async function getStaticPaths() {
     const posts = await getCollection('posts', ({ data }) => !data.draft)
     return posts.map(post => ({ params: { slug: post.slug }, props: { post } }))
   }

   const { post } = Astro.props
   const { Content } = await post.render()
   ---
   <BlogPostLayout title={post.data.title} description={post.data.description}>
     <Content />
   </BlogPostLayout>
   ```

4. **Bài mẫu 1** — `4-tieu-chi-cham-diem-ielts-writing.mdx`:
   - Frontmatter: title, description, publishedAt, tags: ["IELTS Writing", "Cách chấm điểm"]
   - Nội dung: Giải thích 4 tiêu chí (Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy)
   - Mỗi tiêu chí ~200 từ với ví dụ cụ thể
   - CTA cuối bài: nhúng `<CtaBanner />`

5. **Bài mẫu 2** — `loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx`:
   - Frontmatter: title, description, publishedAt, tags: ["IELTS Writing", "Lỗi thường gặp"]
   - Nội dung: Top 5-7 lỗi phổ biến của người Việt (dịch từng chữ, thiếu article, lạm dụng passive voice...)
   - Kèm ví dụ sai/đúng dạng table
   - CTA giữa và cuối bài

## Success Criteria

- [ ] `pnpm --filter @writebuddy/blog build` không có TypeScript errors
- [ ] Route `/` liệt kê 2 bài mẫu
- [ ] Route `/4-tieu-chi-cham-diem-ielts-writing` render đúng
- [ ] Route `/loi-sai-thuong-gap-ielts-writing-nguoi-viet` render đúng
- [ ] Draft posts không xuất hiện trên trang danh sách
- [ ] CTA banner xuất hiện trong mỗi bài

## Risk Assessment

- Astro Content Collections yêu cầu `astro.config.mjs` có `experimental.contentCollectionCache` với một số version → test build sau khi setup
