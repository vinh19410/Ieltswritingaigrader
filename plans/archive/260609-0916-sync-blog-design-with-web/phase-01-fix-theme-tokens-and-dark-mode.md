---
phase: 1
title: "Fix theme tokens and dark mode"
status: completed
effort: "30m"
dependencies: []
---

# Phase 1: Fix theme tokens and dark mode

## Overview

Replace `apps/blog/src/styles/theme.css` với full theme từ `apps/web/src/styles/theme.css` (`:root` light + `.dark {}` dark + `@theme inline` + `@layer base`). Thêm `@custom-variant dark` vào `global.css` để Tailwind v4 `dark:` utilities hoạt động theo `.dark` class.

## Requirements

- Functional: Blog có `:root` light values đúng, `.dark {}` dark values đúng như web
- Non-functional: Không break build, không thay đổi visual đến khi Phase 2 init `.dark` class

## Related Code Files

- Modify: `apps/blog/src/styles/theme.css` — replace toàn bộ
- Modify: `apps/blog/src/styles/global.css` — thêm `@custom-variant dark` ở đầu

## Implementation Steps

1. **`global.css`** — thêm dòng đầu:
   ```css
   @custom-variant dark (&:is(.dark *));
   @import 'tailwindcss';
   @plugin '@tailwindcss/typography';
   @import './theme.css';
   ```

2. **`theme.css`** — replace toàn bộ bằng copy từ `apps/web/src/styles/theme.css` (giữ nguyên 100%):
   - `:root {}` = light mode values (`--background: #ffffff`, `--primary: #030213`, v.v.)
   - `.dark {}` = dark mode values (`--background: oklch(0.145 0 0)`, `--primary: oklch(0.985 0 0)`, v.v.)
   - `@theme inline {}` = map CSS vars sang Tailwind color tokens
   - `@layer base {}` = typography defaults (h1-h4, body, html font-size)

3. Verify build: `pnpm --filter @writebuddy/blog build`

## Success Criteria

- [ ] `pnpm --filter @writebuddy/blog build` passes
- [ ] `apps/blog/src/styles/theme.css` có đủ `:root`, `.dark`, `@theme inline`, `@layer base`
- [ ] `global.css` có `@custom-variant dark (&:is(.dark *))` ở dòng đầu

## Risk Assessment

- Thay `@layer base` mới có typography rules → có thể ảnh hưởng prose styles của `@tailwindcss/typography`. Test bằng cách kiểm tra bài post render đúng sau build.
