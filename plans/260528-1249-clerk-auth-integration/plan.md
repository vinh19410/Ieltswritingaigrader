---
title: "Clerk Auth Integration"
description: "Add Clerk authentication to frontend and backend, protect routes, attach userId to essays/grading data"
status: done
priority: P1
branch: "main"
tags: [auth, clerk, user-system]
blockedBy: []
blocks: [260528-1249-ai-usage-logging, 260528-1249-student-progress-analytics]
created: "2026-05-28T06:16:45.094Z"
createdBy: "ck:plan"
source: skill
---

# Clerk Auth Integration

## Overview

Integrate Clerk (Free tier) as the authentication provider. Frontend wraps the app in ClerkProvider, adds sign-in/sign-up pages, and attaches JWT to API calls. Backend verifies JWT via NestJS Guard and injects userId into request context. All essay submissions and grading results are linked to the authenticated user.

## Context

- Brainstorm: `plans/reports/brainstorm-260528-1249-student-history-and-usage-tracking-report.md`
- This is Sub-project 1 of 3: Auth → Usage Logging → Analytics
- Prerequisite for Sub-projects 2 and 3 (userId required for per-user tracking)

## Key Decisions

- Clerk Free tier (10k MAU)
- `@clerk/clerk-react` for frontend, `@clerk/backend` for JWT verification
- No custom user collection — Clerk is the user store
- userId stored as string (Clerk's `user_xxx` format) in MongoDB documents

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Install and Configure Clerk](./phase-01-install-and-configure-clerk.md) | Done |
| 2 | [Backend Auth Guard](./phase-02-backend-auth-guard.md) | Done |
| 3 | [Frontend Auth Provider](./phase-03-frontend-auth-provider.md) | Done |
| 4 | [Protect Routes and API Calls](./phase-04-protect-routes-and-api-calls.md) | Done |
| 5 | [Link User to Existing Data](./phase-05-link-user-to-existing-data.md) | Done |

## Dependencies

- Clerk account created and application configured in Clerk Dashboard
- `CLERK_PUBLISHABLE_KEY` (frontend) and `CLERK_SECRET_KEY` (backend) env vars set

## Validation Log

### Session 1 — 2026-05-28
**Trigger:** Pre-implementation validation interview
**Questions asked:** 5 (4 initial + 1 contradiction resolution)

#### Questions & Answers

1. **[Architecture]** Endpoints nào cần authentication?
   - Options: Chỉ grading cần auth | Tất cả endpoints cần auth | Grading + writing guide cần auth
   - **Answer:** Initially "Tất cả", revised to "Questions public, grading auth"
   - **Rationale:** User wants partial access UX — questions browsable without login

2. **[Architecture]** api-client.ts là plain module. Làm sao attach JWT?
   - Options: Token injection pattern | Convert to hook | Clerk fetch interceptor
   - **Answer:** Token injection pattern
   - **Rationale:** Keeps api-client as importable module, no hook dependency

3. **[Scope]** User chưa đăng nhập thì UX như thế nào?
   - Options: Partial access (redirect khi submit) | Full redirect | Soft prompt modal
   - **Answer:** Partial access — redirect khi submit
   - **Rationale:** Better UX, users can browse questions before committing to sign up

4. **[Assumptions]** Làm sao document Clerk env vars?
   - Options: .env.example + README | Chỉ README | Setup script
   - **Answer:** .env.example + README
   - **Rationale:** Standard practice, self-documenting for future devs

5. **[Contradiction Resolution]** Answers 1 & 3 conflicted (all auth vs partial access)
   - Options: Questions public, grading auth | Tất cả auth, login trước | Auth + local fallback
   - **Answer:** Questions public, grading auth only
   - **Rationale:** Consistent with partial access UX decision

#### Confirmed Decisions
- Auth scope: Only POST /grading requires auth; GET endpoints public
- Token strategy: setTokenGetter injection pattern in api-client.ts
- UX: Partial access — questions browsable, redirect to sign-in on /submit
- Documentation: .env.example files in both apps + README section

#### Action Items
- [x] Update Phase 4 to reflect partial access (submit-only redirect)
- [x] Update Phase 4 success criteria
- [x] Update Phase 1 to include .env.example creation

#### Impact on Phases
- Phase 1: Add .env.example file creation step
- Phase 4: Redirect only on /submit, not globally. GET endpoints stay unguarded.

### Verification Results
- Claims checked: 12
- Verified: 12 | Failed: 0 | Unverified: 0
- Tier: Standard (5 phases)
- Failures: none

### Whole-Plan Consistency Sweep
- plan.md overview: consistent with partial-access decision
- Phase 2 (Backend Guard): correctly scoped to opt-in @UseGuards, not global
- Phase 3 (Frontend Provider): no redirect logic here, just ClerkProvider + routes — consistent
- Phase 4 (Protect Routes): updated to reflect submit-only redirect + public GET endpoints
- Phase 5 (Link Data): no conflict — userId only written on grading (which requires auth)
- No stale terms, no contradictions found

