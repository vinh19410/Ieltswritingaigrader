---
phase: 1
title: "Quick Fixes (description/title/tag schema)"
status: pending
effort: "20m"
dependencies: []
---

# Phase 1: Quick Fixes

## Overview

3 thay đổi nhỏ, không phụ thuộc nhau: trim description post 1, thêm CollectionPage JSON-LD vào tag pages, và fix homepage title lặp từ "Blog".

## Related Code Files

- Modify: `apps/blog/src/content/posts/4-tieu-chi-cham-diem-ielts-writing.mdx`
- Modify: `apps/blog/src/pages/tag/[tag].astro`
- Modify: `apps/blog/src/layouts/page-layout.astro`

## Implementation Steps

### 1. Trim description post 1 (N1)

File: `apps/blog/src/content/posts/4-tieu-chi-cham-diem-ielts-writing.mdx`

Đổi:
```
description: "Giải thích chi tiết 4 tiêu chí chấm điểm IELTS Writing: Task Achievement, Coherence & Cohesion, Lexical Resource, và Grammatical Range & Accuracy. Kèm ví dụ cụ thể cho từng tiêu chí."
```
Thành:
```
description: "4 tiêu chí chấm điểm IELTS Writing: Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy — kèm ví dụ cụ thể."
```
Target: ≤155 chars.

### 2. Thêm CollectionPage JSON-LD vào tag pages (N2)

File: `apps/blog/src/pages/tag/[tag].astro`

Thêm vào trong `<PageLayout>` (sau thẻ mở, trước `<div class="mb-10">`):
```astro
<script type="application/ld+json" set:html={JSON.stringify({
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  "name": `${tag} — Blog IELTS Writing`,
  "url": `https://blog.writebuddy.io.vn/tag/${tag}`,
  "inLanguage": "vi",
  "description": `Tổng hợp bài viết về ${tag} — tips và chiến lược IELTS Writing cho người Việt.`
})} />
```

Cần thêm `const siteUrl = 'https://blog.writebuddy.io.vn'` hoặc dùng hardcode trong script tag (script tag là `is:inline` context nên không access Astro.site trực tiếp — dùng `set:html` thì OK vì interpolation xảy ra ở server).

### 3. Fix homepage title (L3)

File: `apps/blog/src/layouts/page-layout.astro`

Kiểm tra cách `page-layout.astro` truyền title vào `BaseLayout`. `BaseLayout` render `{title} | WriteBuddy Blog`. Homepage hiện truyền `title="Blog IELTS Writing"` → kết quả: "Blog IELTS Writing | WriteBuddy Blog" (lặp "Blog").

Đổi homepage title prop tại `apps/blog/src/pages/index.astro`:
```astro
<PageLayout title="IELTS Writing Tips" ...>
```
Hoặc đổi thành: `title="IELTS Writing — Tips Cho Người Việt"`

Kết quả: "IELTS Writing Tips | WriteBuddy Blog" — không lặp.

## Success Criteria

- [ ] Description post 1 ≤155 chars
- [ ] Tag page `/tag/IELTS Writing` có CollectionPage JSON-LD trong rendered HTML
- [ ] Homepage title không còn lặp từ "Blog"
