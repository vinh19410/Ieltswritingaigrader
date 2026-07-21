---
phase: 5
title: "Cloudflare Pages Deployment"
status: completed
effort: "1h"
dependencies: [4]
---

# Phase 5: Cloudflare Pages Deployment

## Overview

Deploy `apps/blog` lên Cloudflare Pages tại subdomain `blog.writebuddy.io.vn`. Setup CI script trong root `package.json` và DNS config.

## Requirements

- Functional: `blog.writebuddy.io.vn` serve static HTML từ Cloudflare Pages
- Non-functional: Deploy độc lập với `apps/web` (Cloudflare Workers riêng)

## Architecture

```
apps/web  → Cloudflare Workers  → writebuddy.io.vn       (đã có)
apps/blog → Cloudflare Pages    → blog.writebuddy.io.vn  (mới)
```

Hai project riêng biệt trên Cloudflare dashboard. Pages phù hợp hơn Workers cho static site.

## Related Code Files

- Modify: `package.json` (root) — thêm `deploy:blog` script
- Create: `apps/blog/public/_headers` — security headers
- Create: `apps/blog/public/_redirects` — nếu cần redirect rules

## Implementation Steps

1. **Tạo Cloudflare Pages project** (một lần, qua dashboard):
   - Vào Cloudflare Dashboard → Pages → Create a project
   - Chọn "Direct Upload" (deploy thủ công) hoặc kết nối GitHub
   - Project name: `writebuddy-blog`
   - Build command: `pnpm --filter @writebuddy/blog build`
   - Build output: `apps/blog/dist`
   - Root directory: `/` (monorepo root)

2. **Deploy script** trong root `package.json`:
   ```json
   "deploy:blog": "pnpm --filter @writebuddy/blog build && wrangler pages deploy apps/blog/dist --project-name writebuddy-blog"
   ```
   Lưu ý: `wrangler pages deploy` không cần `wrangler.toml` riêng cho Pages projects.

3. **Security headers** (`apps/blog/public/_headers`):
   ```
   /*
     X-Content-Type-Options: nosniff
     X-Frame-Options: DENY
     Referrer-Policy: strict-origin-when-cross-origin
     Permissions-Policy: camera=(), microphone=(), geolocation=()
   ```

4. **Custom domain setup** (Cloudflare Dashboard):
   - Pages project → Custom domains → Add domain: `blog.writebuddy.io.vn`
   - Cloudflare tự tạo CNAME record nếu domain dùng Cloudflare DNS
   - Nếu domain ở registrar khác: thêm CNAME `blog` → `writebuddy-blog.pages.dev`

5. **Verify deployment**:
   ```bash
   # Build local
   pnpm --filter @writebuddy/blog build
   
   # Preview local
   pnpm --filter @writebuddy/blog preview
   
   # Deploy
   pnpm deploy:blog
   ```

6. **Tùy chọn: GitHub Actions** cho auto-deploy khi push (nếu muốn CI/CD):
   ```yaml
   # .github/workflows/deploy-blog.yml
   name: Deploy Blog
   on:
     push:
       branches: [main]
       paths: ['apps/blog/**']
   jobs:
     deploy:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: pnpm/action-setup@v4
         - run: pnpm install --frozen-lockfile
         - run: pnpm --filter @writebuddy/blog build
         - uses: cloudflare/wrangler-action@v3
           with:
             apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
             command: pages deploy apps/blog/dist --project-name writebuddy-blog
   ```

## Success Criteria

- [ ] `pnpm deploy:blog` chạy không lỗi
- [ ] `https://writebuddy-blog.pages.dev` accessible
- [ ] `https://blog.writebuddy.io.vn` trỏ đúng sau DNS propagation
- [ ] HTTPS tự động (Cloudflare cung cấp)
- [ ] Sitemap accessible tại `https://blog.writebuddy.io.vn/sitemap-index.xml`

## Risk Assessment

- DNS propagation có thể mất 24-48h với non-Cloudflare registrar → test bằng `writebuddy-blog.pages.dev` trước
- Wrangler cần `CLOUDFLARE_API_TOKEN` env var → set trong CI secrets hoặc `wrangler login` local
