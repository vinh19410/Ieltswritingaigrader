---
phase: 1
title: "Monorepo Scaffolding"
status: completed
effort: "2h"
dependencies: []
---

# Phase 1: Monorepo Scaffolding

## Overview

Tạo `apps/blog` Astro app trong monorepo, đăng ký vào pnpm workspace và Turborepo pipeline.

## Requirements

- Functional: `pnpm --filter @writebuddy/blog build` chạy được
- Non-functional: Không ảnh hưởng `apps/web` hay `apps/api` build pipeline

## Related Code Files

- Modify: `pnpm-workspace.yaml` — đã có `apps/*`, không cần sửa
- Modify: `turbo.json` — thêm `check` task nếu cần
- Modify: `package.json` (root) — thêm script `deploy:blog`
- Create: `apps/blog/` — toàn bộ Astro app

## Implementation Steps

1. Scaffold Astro project:
   ```bash
   cd apps && pnpm create astro@latest blog \
     --template minimal \
     --install \
     --no-git \
     --typescript strict
   ```

2. Cập nhật `apps/blog/package.json`:
   ```json
   {
     "name": "@writebuddy/blog",
     "version": "0.0.1",
     "scripts": {
       "dev": "astro dev --port 9002",
       "build": "astro build",
       "preview": "astro preview",
       "typecheck": "astro check"
     }
   }
   ```

3. Thêm integrations vào `apps/blog/astro.config.mjs`:
   ```bash
   cd apps/blog && pnpm add @astrojs/mdx @astrojs/sitemap
   ```
   Tailwind v4 được setup riêng ở Phase 2 — không dùng `@astrojs/tailwind` (integration đó dùng Tailwind v3).

4. Cập nhật `apps/blog/astro.config.mjs`:
   ```js
   import { defineConfig } from 'astro/config'
   import mdx from '@astrojs/mdx'
   import sitemap from '@astrojs/sitemap'

   export default defineConfig({
     site: 'https://blog.writebuddy.io.vn',
     integrations: [mdx(), sitemap()],
     output: 'static',
   })
   ```

5. Thêm script deploy vào root `package.json`:
   ```json
   "deploy:blog": "pnpm --filter @writebuddy/blog build && wrangler pages deploy apps/blog/dist --project-name writebuddy-blog"
   ```

6. Thêm `typecheck` task vào `turbo.json` cho blog nếu chưa có (task `typecheck` đã có, pipeline tự pick up).

7. Verify: `pnpm --filter @writebuddy/blog build` → `apps/blog/dist/` xuất hiện

## Success Criteria

- [ ] `pnpm --filter @writebuddy/blog dev` chạy tại port 9002
- [ ] `pnpm --filter @writebuddy/blog build` tạo `apps/blog/dist/`
- [ ] `pnpm build` (root turbo) không bị break
- [ ] `apps/web` và `apps/api` build không bị ảnh hưởng

## Risk Assessment

- `pnpm create astro` có thể fail nếu network chậm → dùng `--no-install` rồi `pnpm install` riêng
- Tailwind v4 (dùng trong `apps/web`) khác cú pháp với Tailwind v3 mà `@astrojs/tailwind` mặc định dùng → xử lý ở Phase 2
