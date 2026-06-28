---
phase: 1
title: "Deploy Infrastructure"
status: pending
priority: P1
effort: "1.5d"
dependencies: []
---

# Phase 1: Deploy Infrastructure

<!-- Updated: Validation Session 1 - Cloudflare Pages + Render (free tier) + platform default URLs -->
<!-- Updated: Red Team Session 1 - Fix build command, Node 22, CORS parsing, deploy order, pnpm deploy -->

## Overview

Set up production deployment for web (Cloudflare Pages) and API (Render free tier), configure environment separation (Clerk prod, MongoDB Atlas prod cluster), and verify the full auth + grading flow works end-to-end in production.

## Requirements

- Functional: web accessible via *.pages.dev URL, API accessible via *.onrender.com URL, auth flow works, grading endpoint responds
- Non-functional: HTTPS everywhere, env vars never committed. Note: Render free tier has 30-60s cold start after 15min idle — acceptable for soft-launch.

## Architecture

```
User → Cloudflare Pages (SPA) → Render (NestJS API) → MongoDB Atlas (prod cluster)
                                                     → OpenAI API
                              → Clerk (auth)
```

- Cloudflare Pages serves static SPA build from `dist/`
- Render runs Dockerfile with NestJS (free tier, spins down after 15min idle)
- Clerk production instance with allowed origins set to *.pages.dev domain
- Platform default URLs for both web and API (custom domain deferred)

## Related Code Files

- Create: `apps/api/Dockerfile`
- Create: `apps/api/.dockerignore`
- Modify: `apps/api/src/main.ts` (CORS config for production origin)

## Implementation Steps

1. **Cloudflare Pages web deploy**
   - Connect repo to Cloudflare Pages project
   - Set build configuration:
     - Framework preset: None (Vite SPA)
     - Root directory: `/` (monorepo root)
     - Build command: `pnpm install && pnpm --filter @ielts-writing-ai-grader/web build`
     - Build output directory: `apps/web/dist`
   - Set env: `VITE_API_URL` pointing to Render API URL, `VITE_CLERK_PUBLISHABLE_KEY`
   - SPA fallback: Cloudflare Pages auto-handles SPA routing (serves index.html for all paths)
   - **Deploy order: Cloudflare Pages FIRST to get the *.pages.dev URL, then configure Render CORS**

2. **Render API deploy**
   - Create `Dockerfile` using **Node 22 Alpine** (matches `engines: ">=22.13"` in root package.json)
   - Use `pnpm deploy --filter @ielts-writing-ai-grader/api` to create pruned standalone package (avoids full monorepo install OOM on 512MB free tier)
   - Multi-stage build: stage 1 builds contracts + API, stage 2 copies only pruned output
   - Create `.dockerignore` (node_modules, .git, apps/web, .turbo)
   - Connect repo to Render Web Service (Docker, free tier)
   - Set env vars:
     - `NODE_ENV=production`
     - `MONGODB_URI`
     - `MONGODB_DB_NAME`
     - `OPENAI_API_KEY`
     - `CLERK_SECRET_KEY`
     - `PORT=9001`
     - `CORS_ORIGIN` (set after CF Pages URL is known)
   - Health check path: `/health`

3. **CORS configuration**
   - Update `apps/api/src/main.ts` to read `CORS_ORIGIN` env var
   - **Parse as array:** `origin: process.env.CORS_ORIGIN?.split(',').map(s => s.trim()) ?? '*'`
   - **Fallback to `'*'` if CORS_ORIGIN is unset** (prevents chicken-and-egg breakage on first deploy)
   - Set `credentials: true` for auth headers
   - Example: `CORS_ORIGIN=https://project-name.pages.dev,http://localhost:9000`

4. **MongoDB Atlas production cluster**
   - Create dedicated M0 (free) cluster for production
   - Create database user with read/write on `ielts_writing_ai_grader` db (no admin privileges)
   - Whitelist 0.0.0.0/0 (Render free tier has dynamic IPs)
   - Copy connection string to Render env

5. **Clerk production instance**
   - Create Clerk production instance (separate from dev)
   - Set allowed origins to *.pages.dev URL
   - Copy production `CLERK_PUBLISHABLE_KEY` to Cloudflare Pages env
   - Copy production `CLERK_SECRET_KEY` to Render env

6. **API base URL configuration**
   - Verify `VITE_API_URL` is set on Cloudflare Pages pointing to Render URL
   - Existing `api-client.ts` already reads `import.meta.env.VITE_API_URL` with localhost fallback — no code change needed

7. **Smoke test**
   - Verify: load web → sign up → onboarding → select question → submit essay → see grading result
   - Verify: API /health returns 200 on Render URL (note first request may take 30-60s if cold)
   - Verify: auth rejection without token returns 401
   - Verify: CORS headers correct (no browser console errors)

## Success Criteria

- [ ] Web loads on *.pages.dev URL without errors
- [ ] API /health returns 200 on *.onrender.com URL
- [ ] Sign-up/sign-in flow completes with Clerk production instance
- [ ] Grading endpoint returns a valid score response
- [ ] No env secrets committed to git
- [ ] Both dev and prod environments work independently
- [ ] Dockerfile builds without OOM on Render free tier

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| Monorepo build fails on CF Pages | Use `pnpm --filter` from root (matches existing `deploy:web` script pattern) |
| Render free tier cold start (30-60s) | Acceptable for soft-launch; document for users |
| Render Dockerfile build OOM (512MB) | Use `pnpm deploy --filter` for pruned install; multi-stage build |
| CORS misconfiguration blocks auth | Fallback to `'*'` if env unset; deploy web first to get URL |
| MongoDB Atlas free tier limits (512MB) | Monitor usage; sufficient for soft-launch scale |
| Render dynamic IPs require 0.0.0.0/0 on Atlas | Acceptable for free tier; restrict when upgrading |
