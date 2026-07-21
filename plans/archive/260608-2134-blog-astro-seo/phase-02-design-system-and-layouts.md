---
phase: 2
title: "Design System and Layouts"
status: completed
effort: "3h"
dependencies: [1]
---

# Phase 2: Design System and Layouts

## Overview

Thiết lập Tailwind v4 cho `apps/blog`, copy design tokens từ `apps/web/src/styles/theme.css`, tạo base layout, header, footer và blog post layout matching WriteBuddy brand.

## Requirements

- Functional: Trang blog có header với logo WriteBuddy + link về writebuddy.io.vn, footer, dark mode
- Non-functional: Tailwind v4 (không phải v3), dark theme mặc định, responsive

## Architecture

Astro với Tailwind v4 sử dụng `@import 'tailwindcss'` thay vì `@tailwind base/components/utilities`. Không dùng `@astrojs/tailwind` integration vì nó dùng Tailwind v3 config — thay vào đó inject CSS trực tiếp.

```
apps/blog/
├── src/
│   ├── layouts/
│   │   ├── base-layout.astro       # HTML shell, meta, fonts
│   │   ├── blog-post-layout.astro  # Article wrapper với TOC slot
│   │   └── page-layout.astro       # For index/category pages
│   ├── components/
│   │   ├── site-header.astro
│   │   ├── site-footer.astro
│   │   └── cta-banner.astro        # Internal link về writebuddy.io.vn
│   └── styles/
│       ├── global.css              # @import tailwindcss + theme tokens
│       └── theme.css               # Copy từ apps/web (dark tokens only)
```

## Related Code Files

- Create: `apps/blog/src/styles/global.css`
- Create: `apps/blog/src/styles/theme.css`
- Create: `apps/blog/src/layouts/base-layout.astro`
- Create: `apps/blog/src/layouts/blog-post-layout.astro`
- Create: `apps/blog/src/layouts/page-layout.astro`
- Create: `apps/blog/src/components/site-header.astro`
- Create: `apps/blog/src/components/site-footer.astro`
- Create: `apps/blog/src/components/cta-banner.astro`
- Create: `apps/blog/public/og-default.png` — placeholder OG image (gradient + "WriteBuddy" text via ImageMagick)

## Implementation Steps

1. **Tailwind v4 setup** — Không dùng `@astrojs/tailwind` (Tailwind v3 integration), install trực tiếp:
   ```bash
   cd apps/blog
   pnpm add tailwindcss@^4 @tailwindcss/typography
   ```

   `apps/blog/src/styles/global.css`:
   ```css
   @import 'tailwindcss';
   @plugin '@tailwindcss/typography';
   @import './theme.css';
   ```

2. **Copy design tokens** — Copy dark theme variables từ `apps/web/src/styles/theme.css` vào `apps/blog/src/styles/theme.css`. Blog default dark mode:
   ```css
   :root {
     --background: oklch(0.145 0 0);
     --foreground: oklch(0.985 0 0);
     /* ... các biến dark theme từ apps/web */
     --primary: oklch(0.488 0.243 264.376);
     --radius: 0.625rem;
   }
   @theme inline {
     --color-background: var(--background);
     --color-foreground: var(--foreground);
     /* ... */
   }
   ```

3. **Base layout** (`src/layouts/base-layout.astro`):
   ```astro
   ---
   interface Props {
     title: string
     description: string
     ogImage?: string
   }
   const { title, description, ogImage } = Astro.props
   ---
   import '../styles/global.css'
   ---
   <!doctype html>
   <html lang="vi" class="dark">
     <head>
       <meta charset="UTF-8" />
       <meta name="viewport" content="width=device-width" />
       <title>{title} | WriteBuddy Blog</title>
       <meta name="description" content={description} />
       <!-- OG tags injected by SeoHead component (Phase 4) -->
     </head>
     <body class="bg-background text-foreground min-h-screen">
       <slot />
     </body>
   </html>
   ```

4. **Site header** với logo + nav + CTA:
   - Logo "WriteBuddy" link về `https://writebuddy.io.vn`
   - Nav: "Bài viết" (/) 
   - CTA button: "Thử miễn phí →" → `https://writebuddy.io.vn`

5. **CTA banner component** — sticky bottom hoặc inline trong bài viết:
   ```astro
   <div class="rounded-xl border border-primary/20 bg-primary/5 p-6 my-8">
     <p class="font-medium">Thử chấm bài IELTS Writing với AI ngay →</p>
     <a href="https://writebuddy.io.vn" class="btn-primary mt-3 inline-block">
       Dùng miễn phí
     </a>
   </div>
   ```

6. **Blog post layout** — wrap article với prose typography:
   ```astro
   <BaseLayout title={title} description={description}>
     <SiteHeader />
     <main class="max-w-3xl mx-auto px-4 py-12">
       <article class="prose prose-invert prose-lg max-w-none">
         <slot />
       </article>
       <CtaBanner />
     </main>
     <SiteFooter />
   </BaseLayout>
   ```
   `@tailwindcss/typography` đã được install ở Step 1.

7. **OG default image** (`public/og-default.png`) — tạo bằng ImageMagick:
   ```bash
   magick -size 1200x630 gradient:"#1a1a2e-#16213e" \
     -font Inter-Bold -pointsize 72 -fill white \
     -gravity Center -annotate 0 "WriteBuddy Blog" \
     apps/blog/public/og-default.png
   ```
   Nếu không có ImageMagick: dùng Canva/Figma export thủ công, lưu vào `apps/blog/public/og-default.png`.

8. **Fonts** — Google Fonts Inter, load via `<link>` preconnect trong base layout frontmatter:
   ```astro
   import '../styles/global.css'
   // Fonts loaded via <link> in <head> below
   ```
   ```html
   <link rel="preconnect" href="https://fonts.googleapis.com" />
   <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
   <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />

## Success Criteria

- [ ] `pnpm --filter @writebuddy/blog dev` render trang với dark background
- [ ] Header có logo WriteBuddy link về writebuddy.io.vn
- [ ] CTA banner hiển thị đúng
- [ ] Responsive trên mobile (375px) và desktop (1280px)
- [ ] Không có `tailwind.config.js` (không dùng Tailwind v3)
- [ ] `apps/blog/public/og-default.png` tồn tại (1200×630px)

## Risk Assessment

- `@tailwindcss/typography` có thể chưa fully support Tailwind v4 → kiểm tra version `^0.5` hoạt động với v4 `@plugin` syntax
- Font loading chậm → dùng `font-display: swap` và preconnect
