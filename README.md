# IELTS Writing AI Grader

Turborepo workspace for an IELTS Writing AI Grader prototype. The original web design source is the Figma file at https://www.figma.com/design/dire7HIOWQCrB7Bu8IE6Eg/IELTS-Writing-AI-Grader.

## What This Repo Is

- A monorepo with a Vite/React web app, a small API scaffold, and shared contracts.
- Web flow: choose question -> submit essay -> mock grading results -> progress dashboard -> drills -> plans.
- Web entry path: `apps/web/index.html` -> `apps/web/src/main.tsx` -> `apps/web/src/router.tsx` -> `apps/web/src/routes/`.
- API scaffold: `apps/api/src/index.ts` exposes `/health` and a placeholder `/grading` route.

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
    src/index.ts         # Hono API scaffold
packages/
  contracts/
    src/                 # Shared request/response schemas and types
docs/                    # Project docs
```

## Current Prototype Limits

- The API is scaffold-only; it is not a production grading service.
- No persistence or user accounts.
- No real essay upload handling.
- No real grading model; `generateMockGrading` uses word count plus randomness.
- URL routes exist for app sections, but selected question and grading state are still transient browser state.
- Progress, drills, and pricing are static demo content.
- No payment integration, CI, tests, lint script, or deploy config.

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
