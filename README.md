# WriteBuddy — IELTS Writing AI Grader

> Expert IELTS Writing feedback, instantly.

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
- MongoDB for local API data. Run locally via Docker: `docker compose up mongodb -d`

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

## Dev Database (isolated from production)

Local dev reads `MONGODB_URI` from `apps/api/.env` (then root `.env`) and reads/writes that cluster directly. Point it at a **dedicated dev database** — local Docker Mongo or a **separate dev Atlas cluster** — and **never at the production cluster**. A prod URI here means local grading, tests, and seeds mutate real production data.

Production does not read these local `.env` files: Render injects env at runtime (`MONGODB_URI` is `sync:false`), the API `Dockerfile` strips `.env*` at build, and the VPS uses a server-side `env_file`. So repointing the local `.env` isolates dev without touching prod. Never commit any `.env` (all `.env*` are gitignored).

To give the dev database production-shaped data, restore the committed `dump/` snapshot with `mongorestore`. Keep the dev URI in a shell variable so it never lands in shell history, back up first if the dev cluster already holds data, and confirm the host is the dev cluster before a `--drop` restore:

```bash
read -rs DEV_URI                        # paste the dev cluster URI (not echoed)
# Backup existing dev data first (skip if the dev DB is empty):
mongodump --uri "$DEV_URI" --db ielts_writing_ai_grader --out "dump/dev-backup-$(date +%Y%m%d-%H%M%S)"
# Restore the committed prod-shaped dump into the dev cluster:
mongorestore --uri "$DEV_URI" --nsInclude "ielts_writing_ai_grader.*" --drop dump/
unset DEV_URI
```

> Scope note: this isolation covers MongoDB only. Other services in the dev `.env` (SePay, Resend, R2) may still hold production tokens — treat them as shared until separately isolated.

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

The API workspace includes an internal CLI for importing local writing-question JSON exports into MongoDB Atlas as `draft` records only. Public web question reads filter for `published` records, so importer drafts stay hidden. Re-importing an existing record (matched by `contentHash`) updates its content fields but **preserves the existing `status`** — it never resets an admin-published question back to `draft`.

Admins publish, hide, edit, and soft-delete questions from the `/admin/questions` console (status lifecycle `draft` → `published` → `archived`); the importer only ever creates `draft` records. On `/admin/questions/$questionId`, admins can generate or regenerate the three cached learning surfaces (writing guide, collocations, sample essay) before publish — list rows show G/C/E badges and publishing a draft that is missing a surface asks for a soft confirm. Public lazy generation for published questions is unchanged.

The console has two roles, both fail-closed Clerk CSV allowlists in API env (changes need an API restart): `ADMIN_USER_IDS` grants the full console (usage/cost, feedback inbox, users, questions), while `CONTENT_EDITOR_USER_IDS` grants the content-editor role — `/admin/questions` only, for question research and the crawl/publish pipeline. A user in both lists is an admin. The web console resolves the role from `GET /admin/me` and redirects content editors outside their section; the API `AdminGuard` remains the security boundary.

Set local env values without committing sensitive values:

```bash
MONGODB_URI=<atlas-uri>
MONGODB_DB_NAME=ielts_writing_ai_grader
```

The importer loads these values from the shell environment, `apps/api/.env`, or root `.env`, in that precedence order.

Dry-run is the default and connects to MongoDB only to count existing hashes:

```bash
pnpm --filter @writebuddy/api import:writing-questions --input <file>
```

Apply mode is the only write path:

```bash
pnpm --filter @writebuddy/api import:writing-questions --input <file> --apply
```

## Learning Content Prewarm (local only)

Three AI-generated learning surfaces are cached inline on each `writing_questions` doc (writing guide, collocations, sample essay) and generated lazily on first read. Local CLI commands prewarm those caches ahead of users:

```bash
# All-in-one sweep with per-question tracking report (guide → collocations → sample essay):
pnpm --filter @writebuddy/api prewarm:learning-content             # dry-run inventory (no AI calls)
pnpm --filter @writebuddy/api prewarm:learning-content --apply     # generate + persist
# Useful flags: --task task1|task2, --batch-size N, --batch-delay-ms M, --essay-version V, --limit N (first N questions only), --report-dir DIR
# NOTE: attach flags directly WITHOUT a `--` separator — newer pnpm forwards it to the CLI,
# which then treats the flags as plain text and silently ignores them.
```

Apply writes a per-question × per-content tracking report (`success` [cached|generated] / `failed` / `error` with reasons) to `plans/reports/prewarm-learning-content-<timestamp>.json` and `.md`, and exits non-zero when anything failed or errored. Each batch's progress line carries the latest `failed=`/`error=` reason (e.g. a provider outage message), and a sustained provider outage — 10 consecutive `error` results — aborts the sweep early with the reason instead of grinding every question against a dead endpoint. Single-kind sweeps also exist: `prewarm:writing-guide`, `prewarm:sample-essay-framework`.

These commands are local-only: they refuse to run with `NODE_ENV=production`, so point `apps/api/.env` at the dev database and run only one prewarm at a time (concurrent sweeps race and waste tokens).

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
- A weekly in-process `@Cron` job crawls YouPass Task 1/2 and upserts new/changed questions as `draft` for admin review at `/admin/questions`; a manual CLI command (`crawl:writing-questions`) exists for on-demand runs. An admin can also trigger an on-demand scan from the `/admin/questions` "Quét thủ công" button — the cron job, CLI, and manual button all share the same crawl service, guarded by an in-process mutex that rejects overlapping runs. The pipeline never auto-publishes or auto-archives, and there is still no public sample-answer exposure.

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
