# Brainstorm: MVP Public Soft-Launch Readiness

Date: 2026-06-02

## Problem Statement

Project has complete core value loop (auth → question select → essay submit → AI grading → history → tracking → drills) but lacks deployment infrastructure and production hardening for public soft-launch.

## Current State

- Auth: Clerk ✅
- Onboarding: dual-path (entry test / band selection) ✅
- Core flow: question → submit → AI grade → result ✅
- Persistence: submissions, tracking, AI usage logging ✅
- Engagement: SM-2 spaced repetition drills, leaderboard ✅
- Missing: deploy, rate limiting, error handling, landing page, usage quotas, monitoring

## Must-Have for Public Soft-Launch

| # | Item | Effort |
|---|------|--------|
| 1 | Deploy pipeline (Web: Vercel/CF Pages, API: Railway/Fly.io, MongoDB Atlas prod) | 1-2d |
| 2 | Rate limiting on grading endpoint (per-user, e.g. 5/day free) | 0.5d |
| 3 | API error handling (OpenAI timeout, MongoDB drops, web error boundaries) | 1d |
| 4 | Environment separation (Clerk prod, separate MongoDB, env management) | 0.5d |
| 5 | Landing/marketing page (public route before auth, explain product, CTA) | 1-2d |
| 6 | Usage quota enforcement (block over-limit, show "out of credits" message) | 1d |
| 7 | Basic monitoring (Sentry/LogTail for API errors, leverage existing ai-usage-log) | 0.5d |

## Should-Have

- SEO metadata + OG tags
- Loading/skeleton states for AI grading wait
- Email welcome flow (Clerk webhook)
- Mobile responsive QA pass
- Terms of Service + Privacy Policy pages

## Key Risks

1. OpenAI cost — no rate limit = spam risk ($50+/day potential)
2. AI response consistency — grading prompt not user-tested at scale
3. Data privacy — storing user essays requires consent/policy

## Recommended Approach

- Phase 1: Deploy infra + environment separation
- Phase 2: Rate limiting + quota enforcement (cost protection first)
- Phase 3: Error handling + monitoring
- Phase 4: Landing page + legal pages
- Phase 5: Should-have polish items

## Timeline

~1.5-2 weeks focused work for must-have items.

## Decision

User chose: create detailed implementation plan with `/ck:plan` for deploy + hardening.
