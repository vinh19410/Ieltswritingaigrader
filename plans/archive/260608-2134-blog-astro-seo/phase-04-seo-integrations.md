---
phase: 4
title: "SEO Integrations"
status: completed
effort: "1h"
dependencies: [3]
---

# Phase 4: SEO Integrations

## Overview

Thêm sitemap.xml, RSS feed, canonical tags, OG/Twitter meta, robots.txt và structured data (JSON-LD) để đảm bảo Google index đúng cách.

## Requirements

- Functional: sitemap.xml tự động từ Astro sitemap integration, RSS feed tại `/rss.xml`
- Non-functional: Canonical URL đúng domain `blog.writebuddy.io.vn`, hreflang `vi` cho content tiếng Việt

## Related Code Files

- Modify: `apps/blog/astro.config.mjs` — configure sitemap với site URL
- Create: `apps/blog/src/pages/rss.xml.ts`
- Create: `apps/blog/public/robots.txt`
- Modify: `apps/blog/src/layouts/base-layout.astro` — thêm full meta tags
- Create: `apps/blog/src/components/seo-head.astro` — extracted SEO component

## Implementation Steps

1. **Sitemap config** trong `astro.config.mjs` — `@astrojs/sitemap` đã thêm ở Phase 1, chỉ cần đảm bảo `site` được set:
   ```js
   export default defineConfig({
     site: 'https://blog.writebuddy.io.vn',
     integrations: [mdx(), sitemap(), ...],
   })
   ```
   Sitemap tự generate tại `/sitemap-index.xml` và `/sitemap-0.xml`.

2. **RSS feed** (`src/pages/rss.xml.ts`):
   ```ts
   import rss from '@astrojs/rss'
   import { getCollection } from 'astro:content'
   import type { APIContext } from 'astro'

   export async function GET(context: APIContext) {
     const posts = await getCollection('posts', ({ data }) => !data.draft)
     return rss({
       title: 'WriteBuddy Blog — IELTS Writing Tips',
       description: 'Hướng dẫn IELTS Writing cho người Việt',
       site: context.site!,
       items: posts
         .sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf())
         .map(post => ({
           title: post.data.title,
           pubDate: post.data.publishedAt,
           description: post.data.description,
           link: `/${post.slug}/`,
         })),
       customData: `<language>vi</language>`,
     })
   }
   ```
   Thêm package: `pnpm add @astrojs/rss`

3. **SEO head component** (`src/components/seo-head.astro`) — tách meta tags ra khỏi base-layout:
   ```astro
   ---
   interface Props {
     title: string
     description: string
     canonicalUrl: string
     ogImage?: string
     type?: 'website' | 'article'
     publishedAt?: Date
   }
   const { title, description, canonicalUrl, ogImage, type = 'website', publishedAt } = Astro.props
   const ogImageUrl = ogImage ?? 'https://blog.writebuddy.io.vn/og-default.png'
   ---
   <link rel="canonical" href={canonicalUrl} />
   <meta name="description" content={description} />
   <meta property="og:title" content={title} />
   <meta property="og:description" content={description} />
   <meta property="og:image" content={ogImageUrl} />
   <meta property="og:url" content={canonicalUrl} />
   <meta property="og:type" content={type} />
   <meta property="og:locale" content="vi_VN" />
   <meta name="twitter:card" content="summary_large_image" />
   {publishedAt && <meta property="article:published_time" content={publishedAt.toISOString()} />}
   ```

4. **Structured data (JSON-LD)** cho blog posts — thêm vào `blog-post-layout.astro`:
   ```astro
   <script type="application/ld+json" set:html={JSON.stringify({
     "@context": "https://schema.org",
     "@type": "Article",
     "headline": title,
     "description": description,
     "datePublished": publishedAt?.toISOString(),
     "publisher": {
       "@type": "Organization",
       "name": "WriteBuddy",
       "url": "https://writebuddy.io.vn"
     },
     "mainEntityOfPage": canonicalUrl
   })} />
   ```

5. **robots.txt** (`public/robots.txt`):
   ```
   User-agent: *
   Allow: /
   Sitemap: https://blog.writebuddy.io.vn/sitemap-index.xml
   ```

6. **hreflang** trong base layout — vì blog chỉ có tiếng Việt:
   ```html
   <link rel="alternate" hreflang="vi" href={canonicalUrl} />
   <link rel="alternate" hreflang="x-default" href={canonicalUrl} />
   ```

## Success Criteria

- [ ] `/sitemap-index.xml` accessible sau build
- [ ] `/rss.xml` accessible sau build với đúng items
- [ ] `/robots.txt` có Sitemap directive
- [ ] Mỗi trang có `<link rel="canonical">` đúng
- [ ] OG tags render đúng (verify bằng `curl -s localhost:4321/slug | grep og:`)
- [ ] JSON-LD có schema.org Article type trên blog post pages
