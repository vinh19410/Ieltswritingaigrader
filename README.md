# IELTS Writing AI Grader

Client-side Vite/React bundle for an IELTS Writing AI Grader prototype. The original design source is the Figma file at https://www.figma.com/design/dire7HIOWQCrB7Bu8IE6Eg/IELTS-Writing-AI-Grader.

## What This Repo Is

- A static SPA demo, not a production grading service.
- Flow: submit essay -> mock grading results -> progress dashboard -> drills -> plans.
- Entry path: `index.html` -> `src/main.tsx` -> `src/app/App.tsx`.

## Requirements

- Node.js compatible with Vite 6.
- `npm` is the documented default command set in this repo.
- `pnpm-workspace.yaml` exists, but there is no lockfile yet, so package-manager choice is still a repo-level gap.

## Install

```bash
npm i
```

## Run

```bash
npm run dev
```

## Build

```bash
npm run build
```

Build output goes to `dist/`.

## Project Structure

```text
src/
  main.tsx               # App bootstrap
  app/App.tsx            # Tab shell and essay flow
  app/components/        # Feature views and shared UI primitives
  styles/                # Tailwind v4 + theme CSS
docs/                    # Project docs
```

## Current Prototype Limits

- No backend or API.
- No persistence or user accounts.
- No real essay upload handling.
- No real grading model; `generateMockGrading` uses word count plus randomness.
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

- Which package manager should become the canonical one: `npm` or `pnpm`?
- What is the first real backend target: local API, hosted API, or stay frontend-only?
- Should the demo keep the mock grading flow or replace it with a real scoring service next?
