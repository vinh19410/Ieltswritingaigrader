# IELTS Writing AI Grader

Turborepo workspace for an IELTS Writing AI Grader prototype. The original web design source is the Figma file at https://www.figma.com/design/dire7HIOWQCrB7Bu8IE6Eg/IELTS-Writing-AI-Grader.

## What This Repo Is

- A monorepo with a Vite/React web app, a small API scaffold, an internal writing-question importer, and shared contracts.
- Web flow: choose question -> submit essay -> mock grading results -> progress dashboard -> drills -> plans.
- Web entry path: `apps/web/index.html` -> `apps/web/src/main.tsx` -> `apps/web/src/router.tsx` -> `apps/web/src/routes/`.
- API scaffold: `apps/api/src/main.ts` (NestJS)

## Requirements

- Node.js `>=20.19`; this is required by the current TanStack Router packages.
- `pnpm` is the canonical package manager.
- `pnpm-lock.yaml` is the canonical lockfile.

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
pnpm --filter @ielts-writing-ai-grader/api test:writing-questions-importer
```

## Writing Question Importer

The API workspace includes an internal CLI for importing local writing-question JSON exports into MongoDB Atlas as `draft` records only. The web app does not read these records yet.

Set local env values without committing sensitive values:

```bash
MONGODB_URI=<atlas-uri>
MONGODB_DB_NAME=ielts_writing_ai_grader
```

The importer loads these values from the shell environment, `apps/api/.env`, or root `.env`, in that precedence order.

Dry-run is the default and connects to MongoDB only to count existing hashes:

```bash
pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file>
```

Apply mode is the only write path:

```bash
pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file> --apply
```

## Project Structure

```text
apps/
  web/
    src/main.tsx         # App bootstrap and RouterProvider mount
    src/router.tsx       # TanStack Router instance
    src/routes/          # File-based section routes
    src/app/             # Sidebar shell and transient essay flow state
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

- The API is scaffold-only; it is not a production grading service.
- No user accounts.
- Persistence exists only for internal draft writing-question imports; essay history and web question data are still not persisted.
- No real essay upload handling.
- No real grading model; `generateMockGrading` uses word count plus randomness.
- URL routes exist for app sections, but selected question and grading state are still transient browser state.
- Progress, drills, and pricing are static demo content.
- No payment integration, CI, root test script, lint script, or deploy config.
- No live YouPass crawler, Cloudflare bypass, auto-publish flow, or public sample-answer exposure.

## Docs

- [Project overview and PDR](./docs/project-overview-pdr.md)
- [Codebase summary](./docs/codebase-summary.md)
- [Code standards](./docs/code-standards.md)
- [System architecture](./docs/system-architecture.md)
- [Project roadmap](./docs/project-roadmap.md)
- [Deployment guide](./docs/deployment-guide.md)
- [Design guidelines](./docs/design-guidelines.md)

## Open Questions

- Should the placeholder API become the real grading boundary next, or stay scaffold-only while the web demo is refined?
- Should the demo keep the mock grading flow until persistence exists?
