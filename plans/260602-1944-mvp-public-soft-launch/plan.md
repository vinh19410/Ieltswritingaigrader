---
title: "MVP Public Soft-Launch"
description: "Deploy pipeline, rate limiting, error handling, monitoring, landing page, and legal pages for public free-tier launch"
status: pending
priority: P1
branch: "main"
tags: [deploy, hardening, mvp]
blockedBy: []
blocks: []
created: "2026-06-02T12:51:25.116Z"
createdBy: "ck:plan"
source: skill
---

# MVP Public Soft-Launch

## Overview

Take the feature-complete IELTS Writing AI Grader from local prototype to publicly accessible free-tier soft-launch. Core value loop (auth → question → submit → AI grade → history → tracking → drills) is complete. This plan covers deploy infrastructure, cost protection (rate limiting + quotas), production error handling, monitoring, and user-facing landing/legal pages.

## Context

- Brainstorm report: `plans/reports/brainstorm-260602-1944-mvp-public-soft-launch-readiness-report.md`
- Stack: pnpm monorepo (Turborepo), Vite + React (web), NestJS + MongoDB (API), Clerk auth
- Target: public soft-launch with free tier, ~100-500 initial users
- Critical cost risk: OpenAI grading calls ~$0.02-0.05 each, no current limit

## Phases

| Phase | Name | Status | Effort | Priority |
|-------|------|--------|--------|----------|
| 1 | [Deploy Infrastructure](./phase-01-deploy-infrastructure.md) | Pending | 1.5d | P1 |
| 2 | [Rate Limiting and Usage Quotas](./phase-02-rate-limiting-and-usage-quotas.md) | Pending | 1.5d | P1 |
| 3 | [Error Handling and Monitoring](./phase-03-error-handling-and-monitoring.md) | Pending | 1d | P1 |
| 4 | [Landing Page and Legal](./phase-04-landing-page-and-legal.md) | Pending | 1.5d | P2 |

## Dependencies

- Phase 2 depends on Phase 1 (need deployed API to validate rate limiting in prod)
- Phase 3 depends on Phase 1 (monitoring requires deployed env)
- Phase 4 can run in parallel with Phase 2/3

## Key Decisions

- **Web deploy**: Cloudflare Pages (free, auto-handles SPA routing, platform default *.pages.dev URL)
- **API deploy**: Render free tier (Docker, 30-60s cold start after 15min idle — acceptable for soft-launch)
- **Domain**: Platform default URLs for now (*.pages.dev, *.onrender.com); custom domain deferred
- **Rate limit storage**: MongoDB (already have it, avoid adding Redis for MVP)
- **Monitoring**: Sentry (free tier: 5k errors/month) + existing ai-usage-log collection
- **Quota model**: 10 grading submissions/day per user (free tier)
- **OpenAI timeout**: Keep existing 25s (already configured), add retry logic only
- **Landing page language**: Vietnamese only

## Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| OpenAI cost spike from abuse | High (10/day × $0.05 × 500 users = $250/day worst-case) | Phase 2 rate limit + quota enforcement |
| Render cold start (30-60s) | Medium | Acceptable for soft-launch; document for users |
| Clerk prod instance misconfiguration | Medium | Test auth flow immediately after Phase 1 |
| MongoDB Atlas 0.0.0.0/0 whitelist | Low | Required for Render dynamic IPs; restrict on paid tier |

## Timeline

~5-6 working days total. Phase 1 first, Phase 2+3+4 follow (Phase 4 parallel with 2+3).

---

## Validation Log

### Session 1 — 2026-06-02
**Trigger:** User requested plan validation before implementation

### Verification Results
- **Tier:** Standard (4 phases)
- **Claims checked:** 8
- **Verified:** 7 | **Failed:** 1 | **Unverified:** 0

#### Failures
1. [Fact Checker] Phase 3 claimed "Add 30s timeout to OpenAI" — actual: timeout already configured at 25s in `apps/api/src/grading/grading.service.ts:33` via `new OpenAI({ timeout: 25_000 })`. Corrected: phase now focuses on retry logic only.

#### Questions & Answers

1. **[Architecture]** Web hosting platform?
   - Options: Vercel (Recommended) | Cloudflare Pages | Netlify
   - **Answer:** Cloudflare Pages
   - **Rationale:** User preference; free, fast, auto-handles SPA routing

2. **[Architecture]** API hosting platform?
   - Options: Railway (Recommended) | Render | Fly.io
   - **Answer:** Render
   - **Rationale:** User preference; free tier available with Docker support

3. **[Scope]** Free tier quota limit?
   - Options: 5/day (Recommended) | 3/day | 10/day
   - **Answer:** 10 gradings/day
   - **Rationale:** More generous for active learners; higher cost ceiling acceptable

4. **[Assumptions]** OpenAI timeout value?
   - Options: Keep existing 25s (Recommended) | Change to 30s
   - **Answer:** Keep existing 25s
   - **Rationale:** Already working; no reason to change

5. **[Architecture]** Domain strategy?
   - Options: Platform default URL first (Recommended) | Custom domain now
   - **Answer:** Platform default URL first
   - **Rationale:** Faster launch, custom domain later

6. **[Scope]** Landing page language?
   - Options: Vietnamese only (Recommended) | Bilingual | English only
   - **Answer:** Vietnamese only
   - **Rationale:** Target user base is Vietnamese IELTS learners

7. **[Tradeoffs]** Render pricing tier?
   - Options: Free tier (cold start) | Starter $7/mo (Recommended)
   - **Answer:** Free tier (cold start tradeoff)
   - **Rationale:** Acceptable for soft-launch scale; upgrade when needed

#### Confirmed Decisions
- Cloudflare Pages for web — free, SPA-friendly
- Render free tier for API — cold start acceptable for MVP
- 10/day grading quota — generous for learners, monitor cost
- Keep existing 25s OpenAI timeout — add retry only
- Vietnamese-only landing page — match target audience
- Platform default URLs — defer custom domain

#### Action Items
- [x] Update Phase 1: Vercel → Cloudflare Pages, Railway → Render
- [x] Update Phase 2: quota 5 → 10
- [x] Update Phase 3: remove "add timeout", clarify "add retry only"
- [x] Update Phase 4: Vietnamese only, remove bilingual consideration

#### Impact on Phases
- Phase 1: Major rewrite — new platforms (Cloudflare Pages + Render)
- Phase 2: Minor — quota number changed from 5 to 10
- Phase 3: Minor — corrected OpenAI timeout claim, focus on retry
- Phase 4: Minor — confirmed Vietnamese only

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03, phase-04
- Decision deltas checked: 7
- Reconciled stale references: 4 (Vercel→CF Pages, Railway→Render, 5→10 quota, timeout claim)
- Unresolved contradictions: 0

---

## Red Team Review

### Session — 2026-06-02
**Reviewers:** Security Adversary, Assumption Destroyer, Failure Mode Analyst
**Findings:** 15 (12 accepted, 3 rejected)
**Severity breakdown:** 2 Critical, 7 High, 6 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | CF Pages build command fails (workspace deps) | Critical | Accept | Phase 1 |
| 2 | Quota TOCTOU race (concurrent bypass) | Critical | Accept | Phase 2 |
| 3 | Node 20 Dockerfile vs engines >=22.13 | High | Accept | Phase 1 |
| 4 | Global filter swallows ZodExceptionFilter | High | Accept | Phase 3 |
| 5 | Landing page route collision with _app/index | High | Accept | Phase 4 |
| 6 | QuotaGuard userId untyped contract | High | Accept | Phase 2 |
| 7 | CORS_ORIGIN comma string not parsed as array | Medium | Accept | Phase 1 |
| 8 | CORS chicken-and-egg on first deploy | High | Accept | Phase 1 |
| 9 | Render OOM on full monorepo install | High | Accept | Phase 1 |
| 10 | MongoDB 0.0.0.0/0 + env leak = DB exposure | High | Reject | — |
| 11 | Missing NODE_ENV=production in env list | Medium | Accept | Phase 1 |
| 12 | Health check response shape breaking change | Medium | Accept | Phase 3 |
| 13 | Sentry init misses bootstrap errors | Medium | Reject | — |
| 14 | Orphan essay docs on grading failure | Medium | Reject | — |
| 15 | 429 discrimination (throttler vs quota) | Medium | Accept | Phase 2 |

#### Rejection Rationale
- **#10:** Already accepted as known risk in validation (free tier has no static IPs). Mitigated with minimal DB user privileges + documented as upgrade trigger.
- **#13:** Edge case — import-time crashes visible in Render raw logs. Adding --import instrumentation is overengineering for MVP.
- **#14:** Pre-existing issue outside plan scope. Documented for post-MVP data integrity pass.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03, phase-04
- Decision deltas checked: 12
- Reconciled stale references: 8
- Unresolved contradictions: 0
