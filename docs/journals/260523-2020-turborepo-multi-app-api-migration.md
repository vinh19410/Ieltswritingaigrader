---
date: 2026-05-23
topic: turborepo-multi-app-api-migration
---

# Turborepo Multi-App API Migration

## Context

Executed the plan at `plans/20260523-2020-turborepo-multi-app-api/plan.md`. Goal: move the single Vite SPA into a workspace layout and add a small API/contracts boundary for future grading work.

Historical note: package-manager decisions in this entry describe the 2026-05-23 state. They were superseded on 2026-05-24 when the repo moved to pnpm.

## What Happened

- At the time, root package became an npm workspace with `apps/*` and `packages/*`.
- Added `turbo.json` and shared `tsconfig.base.json`.
- Moved the web runtime into `apps/web` with app-local package, Vite, PostCSS, and TypeScript config.
- Added `apps/api` with Hono `/health` and placeholder `/grading`.
- Added `packages/contracts` with Zod schemas and inferred TypeScript types.
- Updated README, docs, roadmap, and plan files to match the new layout.
- Patched Vite from 6.3.5 to 6.4.2 to clear the high-severity npm audit finding.

## Decisions

- Superseded: repo package management moved to pnpm on 2026-05-24.
- Keep web mock grading client-side for now; do not wire the web app to scaffold-only API.
- Keep API response explicit that real scoring is not wired yet.
- Keep verification lightweight: build, typecheck, audit, and localhost API smoke.

## Verification

- At the time, `npm run check` passed.
- At the time, `npm audit --audit-level high` passed with zero vulnerabilities.
- API smoke passed for `GET /health` and placeholder `POST /grading` after starting the server on `PORT=3031`.

## Next

- Add automated tests once real API behavior or deterministic grading logic exists.
- Decide whether next work wires the web app to the API or implements real grading first.

## Unresolved Questions

- None blocking.
