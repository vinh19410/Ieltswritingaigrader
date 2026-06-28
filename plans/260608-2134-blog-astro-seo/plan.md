---
title: "Blog Astro SEO - blog.writebuddy.io.vn"
description: ""
status: completed
priority: P2
branch: "main"
tags: []
blockedBy: []
blocks: []
created: "2026-06-08T14:40:43.247Z"
createdBy: "ck:plan"
source: skill
---

# Blog Astro SEO - blog.writebuddy.io.vn

## Overview

Thêm `apps/blog` (Astro + MDX + Tailwind v4) vào monorepo WriteBuddy. Blog deploy lên `blog.writebuddy.io.vn` qua Cloudflare Pages. Mục tiêu SEO on-page thị trường Vietnam (IELTS writing tips, tiếng Việt là chính) và tăng credibility cho landing page.

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Monorepo Scaffolding](./phase-01-monorepo-scaffolding.md) | Pending | 2h |
| 2 | [Design System and Layouts](./phase-02-design-system-and-layouts.md) | Pending | 3h |
| 3 | [Content Collections and Sample Posts](./phase-03-content-collections-and-sample-posts.md) | Pending | 2h |
| 4 | [SEO Integrations](./phase-04-seo-integrations.md) | Pending | 1h |
| 5 | [Cloudflare Pages Deployment](./phase-05-cloudflare-pages-deployment.md) | Pending | 1h |

## Key Decisions

- **Astro** over Ghost/Next.js: zero hosting cost, static HTML mặc định, fits monorepo
- **Tailwind v4** matching `apps/web` — share design tokens via CSS custom properties (copy theme.css)
- **No CMS**: MDX files committed to git, developer-authored content
- **blog.writebuddy.io.vn** subdomain (không phải `/blog` trong SPA) — static HTML crawlable by Google

## Dependencies

None — `apps/blog` là standalone Astro app, không cần shared packages.

## Validation Log

### Session 1 — 2026-06-08
**Trigger:** Post-plan validate interview
**Questions asked:** 4

#### Questions & Answers

1. **[Architecture]** Phase 1 add @astrojs/tailwind nhưng Phase 2 lại remove nó. Nên xử lý thế nào?
   - Options: Bỏ @astrojs/tailwind khỏi Phase 1 | Giữ nguyên
   - **Answer:** Bỏ @astrojs/tailwind khỏi Phase 1 hoàn toàn
   - **Rationale:** Tránh install-then-remove cycle, Phase 1 chỉ add `@astrojs/mdx` + `@astrojs/sitemap`, Tailwind v4 setup toàn bộ ở Phase 2

2. **[Assumptions]** wrangler không có trong devDependencies — deploy:web đang gọi như thế nào?
   - Options: Add wrangler root devDeps | Global install
   - **Answer:** Global install — không cần thêm vào devDependencies
   - **Rationale:** Wrangler đã có global trên máy dev, deploy:blog script dùng cùng approach với deploy:web hiện tại

3. **[Architecture]** Phase 2 dùng `<link rel="stylesheet">` — Astro idiomatic là import trong frontmatter?
   - Options: import trong frontmatter | link tag trong HTML
   - **Answer:** import trong frontmatter (Astro way)
   - **Rationale:** Vite/Astro xử lý bundle và content-hash CSS khi dùng import, link tag static path có thể không work đúng với Astro build

4. **[Scope]** Phase 4 reference og-default.png nhưng file không được tạo trong bất kỳ phase nào?
   - Options: Tạo placeholder OG image trong Phase 2 | Skip fallback OG
   - **Answer:** Tạo placeholder OG image trong Phase 2
   - **Rationale:** OG image cần có trước khi Phase 4 SEO integration reference nó; thêm vào Phase 2 ImageMagick step

#### Confirmed Decisions
- @astrojs/tailwind: không install → Phase 1 chỉ có mdx + sitemap
- wrangler: global install, không thêm devDeps
- CSS injection: `import '../styles/global.css'` trong base-layout frontmatter
- OG default: `apps/blog/public/og-default.png` tạo ở Phase 2 Step 7

#### Action Items
- [x] Phase 1: xóa @astrojs/tailwind khỏi install command
- [x] Phase 2: step 1 không còn `pnpm remove`, add `@tailwindcss/typography` cùng tailwindcss
- [x] Phase 2: base-layout dùng `import` thay `<link>` tag
- [x] Phase 2: thêm Step 7 tạo og-default.png

#### Impact on Phases
- Phase 1: astro.config.mjs không có tailwind integration
- Phase 2: Step 1 simplified, Step 3 dùng import pattern, Step 7 mới (OG image)
- Phase 4: og-default.png reference valid sau Phase 2

### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 8
- **Verified:** 6 | **Failed:** 0 | **Unverified:** 2

#### Verified
- `pnpm-workspace.yaml` có `apps/*` glob — VERIFIED
- `turbo.json` có `typecheck` task — VERIFIED
- `apps/web/src/styles/theme.css` tồn tại — VERIFIED
- Không có `.github/workflows` → CI step Phase 5 là optional — VERIFIED
- wrangler dùng global install (không có trong devDeps) — VERIFIED
- `deploy:web` script pattern trong root package.json — VERIFIED

#### Unverified
- `@tailwindcss/typography` Tailwind v4 `@plugin` syntax compatibility — cần test sau install
- Astro Content Collections `experimental.contentCollectionCache` requirement — depends on Astro version được install

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01 → phase-05
- Decision deltas checked: 4
- Reconciled stale references: 3 (tailwind install, CSS link tag, missing og-default.png)
- Unresolved contradictions: 0
