---
phase: 2
title: "Add dark/light toggle"
status: completed
effort: "30m"
dependencies: [1]
---

# Phase 2: Add dark/light toggle

## Overview

Thêm inline script vào `base-layout.astro` để init dark mode trước khi paint (tránh flash). Thêm toggle button vào `site-header.astro` dùng vanilla JS, persist preference vào `localStorage`.

## Requirements

- Functional: Click toggle → switch light/dark, refresh giữ nguyên preference
- Non-functional: Không flash khi load (script inline trước paint), không dùng framework JS

## Related Code Files

- Modify: `apps/blog/src/layouts/base-layout.astro` — thêm inline script trong `<head>`, bỏ hardcode `class` trên `<html>`
- Modify: `apps/blog/src/components/site-header.astro` — thêm toggle button với sun/moon icon

## Implementation Steps

1. **`base-layout.astro`** — bỏ `class="dark"` khỏi `<html>`, thêm inline script trước `</head>`:
   ```html
   <html lang="vi">
     <head>
       ...
       <!-- Must run before paint to avoid flash -->
       <script is:inline>
         const stored = localStorage.getItem('theme')
         const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
         if (stored === 'dark' || (!stored && prefersDark)) {
           document.documentElement.classList.add('dark')
         }
       </script>
     </head>
   ```

2. **`site-header.astro`** — thêm toggle button sau CTA link:
   ```html
   <button
     id="theme-toggle"
     aria-label="Toggle dark mode"
     class="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-md"
   >
     <!-- Sun icon (shown in dark mode) -->
     <svg id="icon-sun" ...>...</svg>
     <!-- Moon icon (shown in light mode) -->
     <svg id="icon-moon" ...>...</svg>
   </button>

   <script>
     const toggle = document.getElementById('theme-toggle')
     const sun = document.getElementById('icon-sun')
     const moon = document.getElementById('icon-moon')

     function updateIcons() {
       const isDark = document.documentElement.classList.contains('dark')
       sun.style.display = isDark ? 'block' : 'none'
       moon.style.display = isDark ? 'none' : 'block'
     }

     updateIcons()

     toggle?.addEventListener('click', () => {
       const isDark = document.documentElement.classList.toggle('dark')
       localStorage.setItem('theme', isDark ? 'dark' : 'light')
       updateIcons()
     })
   </script>
   ```

3. Verify: dev server, check toggle works, check localStorage persists, check no flash on reload

## Success Criteria

- [ ] Click toggle chuyển dark/light đúng
- [ ] Refresh giữ nguyên preference (localStorage)
- [ ] Không có FOUC (flash of unstyled content) khi load
- [ ] Blog index page và post page đều toggle được

## Risk Assessment

- Inline script `is:inline` trong Astro không bị bundled hay deferred — chạy synchronous trước paint. Đúng cách.
- Sun/moon icons: dùng inline SVG từ Lucide để không cần thêm dependency.
