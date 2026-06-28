---
phase: 3
title: "P1 Tag Archive Pages"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 3: P1 Tag Archive Pages

## Overview

Create `/tag/[tag]` static route that aggregates posts by tag. Builds topical authority clusters — "IELTS Writing" tag page aggregates all relevant posts, improving crawlability and internal PageRank flow.

## Requirements

- Functional: `/tag/[tag]` renders list of posts with that tag
- Functional: Static paths generated from all unique tags across all posts
- Functional: Tag links in `[slug].astro` post header link to archive pages
- Functional: Homepage tag badges also link to archive pages
- Non-functional: Follows existing page style (PageLayout, same card component as index)

## Related Code Files

- Create: `apps/blog/src/pages/tag/[tag].astro`
- Modify: `apps/blog/src/pages/[slug].astro` — link tags to `/tag/[tag]`
- Modify: `apps/blog/src/pages/index.astro` — link tag badges to `/tag/[tag]`

## Implementation Steps

### 1. Create `apps/blog/src/pages/tag/[tag].astro`

```astro
---
import { getCollection } from 'astro:content'
import PageLayout from '../../layouts/page-layout.astro'

export async function getStaticPaths() {
  const posts = await getCollection('posts', ({ data }) => !data.draft)
  const tags = [...new Set(posts.flatMap(p => p.data.tags))]
  return tags.map(tag => ({
    params: { tag },
    props: { tag, posts: posts.filter(p => p.data.tags.includes(tag)) },
  }))
}

const { tag, posts } = Astro.props
const sorted = posts.sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf())
---
<PageLayout
  title={`${tag} — Blog IELTS Writing`}
  description={`Tổng hợp bài viết về ${tag} — tips và chiến lược IELTS Writing cho người Việt.`}
>
  <div class="mb-10">
    <h1 class="text-3xl font-bold text-foreground mb-2">{tag}</h1>
    <p class="text-muted-foreground">{sorted.length} bài viết</p>
  </div>
  <ul class="space-y-8">
    {sorted.map(post => (
      <li class="border border-border rounded-lg p-6 hover:border-primary/50 transition-colors">
        <a href={`/${post.id}`} class="block group">
          <h2 class="text-xl font-semibold text-foreground group-hover:text-primary transition-colors mb-2">
            {post.data.title}
          </h2>
          <p class="text-muted-foreground text-sm mb-3">{post.data.description}</p>
          <time class="text-xs text-muted-foreground" datetime={post.data.publishedAt.toISOString()}>
            {post.data.publishedAt.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' })}
          </time>
        </a>
      </li>
    ))}
  </ul>
</PageLayout>
```

### 2. `[slug].astro` — make tag links clickable

Replace the static tag display span with linked tags:

```astro
{post.data.tags.length > 0 && (
  <span class="ml-3 flex gap-2 flex-wrap">
    {post.data.tags.map(tag => (
      <a href={`/tag/${tag}`} class="hover:text-primary transition-colors">{tag}</a>
    ))}
  </span>
)}
```

### 3. `index.astro` — link tag badges to archive

Replace static `<span>` tags in the post list:

```astro
{post.data.tags.map(tag => (
  <a href={`/tag/${tag}`} class="bg-muted text-muted-foreground px-2 py-0.5 rounded hover:bg-muted/80 transition-colors">{tag}</a>
))}
```

## Success Criteria

- [ ] `/tag/IELTS Writing` renders with list of matching posts
- [ ] All unique tags have a static path generated (verify with `pnpm --filter blog build` — no 404s)
- [ ] Tags in post header are `<a>` links to `/tag/[tag]`
- [ ] Tags in homepage card list are `<a>` links to `/tag/[tag]`
- [ ] Build passes: `pnpm --filter blog build`

## Risk Assessment

- Tag slugs with spaces/special chars: Astro encodes URL params correctly for Vietnamese tag names. Test with "IELTS Writing" (space) — Astro `getStaticPaths` uses the raw tag string as param; URL will be `/tag/IELTS%20Writing`. If cleaner slugs are needed, add a `slugify` util (e.g. replace spaces with hyphens). Keep it simple for now — real tags are short English phrases.
