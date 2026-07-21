# WriteBuddy — IELTS Writing AI Grader

> AI-powered IELTS writing feedback, instantly.

Turborepo workspace for WriteBuddy, an AI-powered IELTS Writing grader targeting the Vietnam market. The original web design source is the Figma file at https://www.figma.com/design/dire7HIOWQCrB7Bu8IE6Eg/IELTS-Writing-AI-Grader.

## What This Repo Is

- A monorepo with a Vite/React web app, a NestJS API, an internal writing-question importer, and shared contracts.
- Web flow: choose a question or use the direct custom checker (single typed essay textarea or one uploaded file) / random Full Test -> submit essay -> API grading result -> progress dashboard -> drills -> plans; authenticated users can also share a submission and comment on the shared view.
- Web entry path: `apps/web/index.html` -> `apps/web/src/main.tsx` -> `apps/web/src/router.tsx` -> `apps/web/src/routes/`.
- Web state: TanStack Query owns API state; Zustand owns transient selected-question/result state plus browser-persisted Full Test demo state.
- API entry path: `apps/api/src/main.ts` -> `apps/api/src/app.module.ts`.

## Requirements

- Node.js `>=22.13`; this matches the workspace engine and API Docker runtime.
- `pnpm` is the canonical package manager.
- `pnpm-lock.yaml` is the canonical lockfile.
- Redis (for payment-event pub/sub and leaderboard caching). Run locally via Docker: `docker compose up redis -d`

## Install

```bash
pnpm install
```

## Run

```bash
pnpm run dev
```

Runs the workspace dev graph through Turborepo. The web app runs with Vite, and the API workspace starts from its local dev script.
Turbo is configured to use the interactive TUI, so `pnpm run dev` opens task-specific logs in the terminal.
Local dev ports are fixed at `http://localhost:9000` for the web UI and `http://localhost:9001` for the API.

## Build

```bash
pnpm run build
```

Build output goes to each workspace `dist/` folder.

## Check

```bash
pnpm run typecheck
pnpm run check
pnpm test
pnpm run test:e2e
pnpm run test:e2e:profile:setup
pnpm run test:e2e:profile
pnpm --filter @writebuddy/api test:writing-questions-importer
```

`test:e2e:profile:setup` opens a project-local Chrome profile under `.playwright/chrome-profile/writebuddy` and saves Playwright auth state to `.playwright/auth/writebuddy-storage-state.json`. Use it for local automation that should not touch your daily Chrome profile.

## Writing Question Importer

The API workspace includes an internal CLI for importing local writing-question JSON exports into MongoDB Atlas as `draft` records only. Public web question reads filter for `published` records, so importer drafts stay hidden until a review/publish flow exists.

Set local env values without committing sensitive values:

```bash
MONGODB_URI=<atlas-uri>
MONGODB_DB_NAME=ielts_writing_ai_grader
```

The importer loads these values from the shell environment, `apps/api/.env`, or root `.env`, in that precedence order.

Dry-run is the default and connects to MongoDB only to count existing hashes:

```bash
pnpm --filter @writebuddy/api import:writing-questions -- --input <file>
```

Apply mode is the only write path:

```bash
pnpm --filter @writebuddy/api import:writing-questions -- --input <file> --apply
```

## Project Structure

```text
apps/
  web/
    src/main.tsx         # App bootstrap, QueryClientProvider, and RouterProvider mount
    src/router.tsx       # TanStack Router instance
    src/routes/          # File-based section routes
    src/app/             # Sidebar shell, query helpers, and transient flow store
    src/app/components/  # Feature views and shared UI primitives
    src/styles/          # Tailwind v4 + theme CSS
  api/
    src/main.ts          # NestJS bootstrap
    src/app.module.ts    # Root module
    src/grading/         # POST /grading controller
    src/writing-questions/ # GET /writing-questions controller + service
    src/database/        # MongoDB native driver module
    src/commands/        # CLI commands (importer, crawler)
    src/writing-question-importer/ # Import logic + tests
    src/writing-question-crawler/  # YouPass crawler logic
packages/
  contracts/
    src/                 # Shared request/response schemas and types
docs/                    # Project docs
```

## Current Prototype Limits

- The API is not production-ready; local grading needs MongoDB and OpenAI runtime configuration.
- Clerk-backed user accounts and authenticated submission history/detail exist, but the full learning-history timeline and durable Full Test history are still incomplete.
- Custom checker supports a single typed essay textarea or one uploaded image/PDF/DOCX file; selected file state is transient, extraction is server-side, and raw uploads are not persisted.
- URL routes exist for app sections, but selected question and displayable latest grading result are still transient browser memory state.
- Tracking progress is API-backed; drills and pricing remain static demo content.
- Root Playwright E2E scripts exist, but no E2E specs are written yet and there is still no root lint script.
- The API has a Docker Hub/VPS deploy path, but production secrets, Docker Hub auth, and web hosting are still operator-managed.
- No live YouPass crawler, Cloudflare bypass, auto-publish flow, or public sample-answer exposure.

## Docs

- [Project overview and PDR](./docs/project-overview-pdr.md)
- [Marketing overview](./docs/marketing-overview.md)
- [Codebase summary](./docs/codebase-summary.md)
- [Code standards](./docs/code-standards.md)
- [System architecture](./docs/system-architecture.md)
- [Project roadmap](./docs/project-roadmap.md)
- [Deployment guide](./docs/deployment-guide.md)
- [Docker Hub VPS deploy runbook](./docs/docker-hub-vps-deploy-runbook.md)
- [Design guidelines](./docs/design-guidelines.md)

## Open Questions

- Should the current API grading path become the production boundary after hardening?
- Should selected question and draft essay state stay memory-only until durable history exists?
