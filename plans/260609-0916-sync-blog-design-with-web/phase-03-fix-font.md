---
phase: 3
title: "Fix font"
status: completed
effort: "15m"
dependencies: [2]
---

# Phase 3: Fix font

## Overview

Bỏ Google Fonts CDN (`fonts.googleapis.com`) khỏi `base-layout.astro`. Thay bằng system font stack `ui-sans-serif, system-ui, 'Inter', sans-serif` để match rendering với web app.

## Requirements

- Functional: Không còn request đến `fonts.googleapis.com`
- Non-functional: Font render gần giống web (Inter có sẵn trên macOS/iOS, hầu hết Windows 11+)

## Related Code Files

- Modify: `apps/blog/src/layouts/base-layout.astro` — xóa 3 `<link>` Google Fonts tags
- Modify: `apps/blog/src/styles/theme.css` (hoặc `global.css`) — thêm `font-family` vào `@layer base body`

## Implementation Steps

1. **`base-layout.astro`** — xóa 3 dòng:
   ```html
   <!-- Remove these -->
   <link rel="preconnect" href="https://fonts.googleapis.com" />
   <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
   <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
   ```
   Cũng xóa `font-[Inter,sans-serif]` khỏi `<body>` class (sẽ handle qua CSS).

2. **`theme.css`** — thêm vào `@layer base` body rule:
   ```css
   body {
     @apply bg-background text-foreground;
     font-family: ui-sans-serif, system-ui, 'Inter', sans-serif;
   }
   ```

3. Verify build: `pnpm --filter @writebuddy/blog build`

## Success Criteria

- [ ] Không còn `fonts.googleapis.com` trong `<head>` của built HTML
- [ ] `pnpm --filter @writebuddy/blog build` passes
- [ ] Body font render dùng system font (kiểm tra DevTools → Computed → font-family)

## Risk Assessment

- Inter không có sẵn trên Android/older Windows → fallback sang `system-ui` → acceptable, không ảnh hưởng SEO hay content
