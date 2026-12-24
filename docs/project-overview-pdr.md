# Project Overview and PDR

Last updated: 2026-10-05

## Overview

**WriteBuddy** is an AI-powered IELTS Writing grader targeting the Vietnam market. It lets learners type or upload IELTS essays and get instant band score feedback across all 4 criteria. The current repo is a pnpm/Turborepo workspace (workspace version **0.0.62**) with a Vite + React SPA, Better Auth sign-in served by a Hono + Cloudflare D1 API (`apps/api-worker`, not in production yet), a legacy NestJS API (`apps/api`, Clerk + MongoDB) that still serves production, shared contracts, an operator Admin Ops Console (`/admin`, allowlist-only), and a canonical IELTS writing framework for samples/rewrites/coaching. Authenticated submission history/detail, sharing, and comments exist, but durable Full Test history, drills, pricing, and full production readiness are still demo or future work.

## Brand

| Element | Value |
|---------|-------|
| Name | WriteBuddy |
| Tagline | "Expert IELTS Writing feedback, instantly" |
| Industry | EdTech — IELTS Test Preparation |
| Market | Vietnam (primary), Southeast Asia (future) |
| Model | Free Trial + Subscription (B2C + B2B) |

## Product Goal

- Let a learner paste an IELTS essay and get immediate feedback.
- Present band scores across the four IELTS criteria.
- Surface recurring errors and targeted practice drills.
- Show a subscription story for both students and educators.

## In Scope Today

- Question selection list for Task 1 and Task 2 prompts.
- Direct custom checker on `/questions?tab=custom`, with a single essay textarea, one uploaded image/PDF/DOCX file path, and `/submit/custom` kept for backward-compatible custom revision/back navigation.
- Essay submission form after a question is selected.
- Standalone submit countdown on `/submit/$questionId` and `/submit/custom`, with task-based timing, final-5-minute warning, and time-up dialog.
- API-backed grading result view.
- Task-specific word-count warnings and optional holistic strengths in grading results.
- Saved submission detail that can replay enriched grading feedback after refresh.
- Authenticated submission sharing with named/anonymous top-level comments; owners can read but not comment on their own shared submission.
- Server auto-email of grading reports after each grade (deep link to `/submissions/{id}`; no PDF attachment). Opt-out via `user_settings.emailGradingPdf`.
- Better Auth for protected app and `apps/api-worker` flows: email and password, Google, password reset. The legacy VPS API still accepts Clerk tokens only.
- Random-only Full Test mode for a 60-minute Task 1 + Task 2 mock session, client-side proctor warnings/forced submit, `no_response` handling, and Task 2-double-weighted Overall.
- API-backed tracking dashboard derived from persisted grading data.
- Local drill exercises with answer feedback.
- Static pricing cards for B2C and B2B plans.
- API health endpoint, writing-question endpoints, writing-guide endpoint, and grading route.
- Shared contract schemas for grading and writing-question payloads.

## Out of Scope Today

- Full learning-history timeline storage beyond saved submission replay.
- Raw file persistence or batch upload; the custom file path is transient, and raw uploads are not stored.
- Payments or checkout.
- LMS, SSO, or enterprise integrations.
- Real analytics pipeline.

## Primary Users

- IELTS learners in Vietnam (18-30, students/workers preparing for study abroad or immigration)
- Self-learners studying independently without center enrollment
- Teachers or tutors who want AI-assisted batch-review workflow (B2B)
- Product/design stakeholders reviewing the demo experience

## Functional Requirements

| ID | Requirement | Status |
| --- | --- | --- |
| FR1 | User can enter an IELTS prompt and essay text | Implemented |
| FR2 | User can switch between Task 1 and Task 2 | Implemented |
| FR3 | App generates a grading result after submit | Implemented through API, not production-hardened |
| FR4 | App shows scores for the four IELTS criteria | Implemented through API response |
| FR5 | App shows example errors and practice drills | Implemented, static data |
| FR6 | App shows plan cards for B2C and B2B | Implemented, static data |
| FR7 | API exposes a health endpoint | Implemented |
| FR8 | API validates a grading request shape | Implemented |
| FR9 | User sees a question list before the submit screen | Implemented |
| FR10 | User sees a task-based submit countdown and can submit or continue at time-up | Implemented |
| FR11 | User can submit a custom essay either as typed text or a single uploaded file | Implemented |
| FR12 | User can reopen saved submission detail and see optional sub-criteria | Implemented; paragraph feedback remains replayable but hidden from the result UI |
| FR13 | User can share an authenticated submission and participate in named/anonymous comments | Implemented; owners cannot self-comment |
| FR14 | Full Test warns on browser compliance violations and force-submits after the third violation | Implemented as client-side enforcement |
| FR15 | Grading results show deterministic word-count warnings and optional holistic strengths | Implemented |
| FR16 | After each grade, the API auto-emails a report with a deep link to the saved submission (no PDF) | Implemented; requires `WEB_APP_ORIGIN` https; gated by `emailGradingPdf` (default true) |
| FR17 | Allowlisted operators can open Admin Ops Console for usage/cost stats, feedback inbox, and users directory | Implemented; fail-closed `ADMIN_USER_IDS` + role-aware `AdminGuard`; separate `/admin` shell. A second role, content-editor (`CONTENT_EDITOR_USER_IDS`), gets `/admin/questions` only for question research/pipeline work and cannot see usage/feedback/users |
| FR18 | Public sample-essay reads serve the framework-versioned cache and lazily generate on first access; operator prewarm is optional and outside the deploy job | Implemented; no activation pointer (removed v0.0.41); see deployment sample-framework rollout |
| FR19 | Fresh improved-essay rewrites enforce framework structure and exactly 10 essay-matched collocations | Implemented; partial collocation lists rejected before cache persist |

## Non-Functional Requirements

| ID | Requirement | Target |
| --- | --- | --- |
| NFR1 | Fast local startup | Vite dev server |
| NFR2 | Clear UI on desktop and mobile | Current design should remain responsive |
| NFR3 | Simple code path | Keep client state shallow |
| NFR4 | No hidden production claims | Docs and UI must stay honest about prototype/API limits |

## Acceptance Criteria For This Repo

- README explains the prototype nature of the app.
- Docs reflect that grading is API-backed but not production-hardened, including the typed and file upload paths.
- Architecture docs match the real entry path and component tree.
- Deployment docs do not promise a live backend or hosted service.
- Workspace commands run from the repo root through Turborepo.

## Current Gaps

- API-backed grading needs production hardening, observability, and automated tests.
- Selected question and displayable latest grading result are browser-memory only; essay text is not copied into the browser flow store.
- Saved submission detail can replay optional sub-criteria and paragraph feedback, but a full learning-history timeline is still incomplete.
- Tracking progress is derived from persisted grading data; drill content is still static.
- `apps/web/vite.config.ts` references `src/assets`, but no asset folder exists yet.
- Fallback and reset flows need automated UI coverage.

## Open Questions

- Should the next product step harden API grading, add user history, or add automated UI coverage?
- Are the B2B plans only a placeholder, or should they be kept as part of the product story?
