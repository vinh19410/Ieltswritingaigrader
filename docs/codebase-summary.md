# Codebase Summary

Last updated: 2026-05-26

## Snapshot

This repo is a pnpm/Turborepo workspace for an IELTS Writing AI Grader prototype. The live product behavior remains the Vite/React web demo, now using TanStack Router for URL-backed app sections. A scaffold-only Hono API, API-local MongoDB writing-question importer, and shared contract package exist for future backend work. There is still no user auth, essay-history persistence, upload pipeline, or deployment adapter.

## Repo Shape

| Path | Role |
| --- | --- |
| `package.json` | Workspace root, pnpm package manager pin, and Turbo scripts |
| `pnpm-workspace.yaml` | Canonical pnpm workspace globs |
| `pnpm-lock.yaml` | Canonical pnpm lockfile |
| `turbo.json` | Build, dev, and typecheck task graph |
| `tsconfig.base.json` | Shared TypeScript defaults and workspace path aliases |
| `apps/web/index.html` | Web app bootstrap shell |
| `apps/web/vite.config.ts` | Vite plugins, TanStack Router generation, `@` alias, fixed local dev port, and `figma:asset/*` resolver |
| `apps/web/src/main.tsx` | React mount point for `RouterProvider` |
| `apps/web/src/router.tsx` | TanStack Router instance and router type registration |
| `apps/web/src/routeTree.gen.ts` | Generated TanStack file route tree; do not hand-edit |
| `apps/web/src/routes/` | File-based section routes for Questions, Submit, Results, Progress, Drills, and Plans |
| `apps/web/src/app/App.tsx` | Thin app wrapper rendered by the root route |
| `apps/web/src/app/app-shell.tsx` | Sidebar shell host and transient essay flow state |
| `apps/web/src/app/components/app-sidebar-menu.tsx` | Top-level sidebar navigation for visible app sections |
| `apps/web/src/app/components/` | Feature views, question data, mock data, and local UI primitives |
| `apps/web/src/styles/` | Tailwind v4 + theme CSS |
| `apps/api/src/index.ts` | Hono API scaffold with health and placeholder grading routes |
| `apps/api/src/writing-question-importer/` | Internal CLI modules for local writing-question JSON imports into MongoDB draft records |
| `packages/contracts/src/` | Shared Zod schemas and inferred request/response types |
| `.env.example` | Placeholder MongoDB env names; no real sensitive values |
| `default_shadcn_theme.css` | Reference theme snapshot from the Figma Make bundle |
| `guidelines/Guidelines.md` | Placeholder guidance file, not active product docs |
| `release-manifest.json` | Large generated metadata bundle, separate from app runtime |

## Runtime Entry Flow

1. Browser loads `apps/web/index.html`.
2. `apps/web/index.html` imports `apps/web/src/main.tsx`.
3. `apps/web/src/main.tsx` mounts `RouterProvider`.
4. `apps/web/src/router.tsx` creates a TanStack Router from the generated route tree.
5. The root route renders the sidebar shell and route outlet.
6. `/questions` shows the available Task 1 and Task 2 prompts.
7. Selecting a question navigates to `/submit` with that prompt stored in transient shell state.
8. `generateMockGrading` returns a synthetic result and navigates to `/results`.
9. Results, Progress, Drills, and Plans sections render static or locally generated demo content.

## Core Feature Modules

| File | Purpose |
| --- | --- |
| `apps/web/src/app/components/question-selection.tsx` | Question-first prompt selection screen |
| `apps/web/src/app/components/writing-questions.ts` | Shared Task 1 and Task 2 question definitions |
| `apps/web/src/app/components/EssaySubmission.tsx` | Task selector, prompt input, essay textarea, submit button |
| `apps/web/src/app/components/GradingResults.tsx` | Overall band, per-criterion cards, error examples, drill CTA |
| `apps/web/src/app/components/ErrorTracking.tsx` | Static Recharts dashboard for progress and error distribution |
| `apps/web/src/app/components/DrillExercises.tsx` | Local multiple-choice practice flow with score tracking |
| `apps/web/src/app/components/SubscriptionPlans.tsx` | Static B2C/B2B pricing cards |
| `apps/web/src/app/components/app-sidebar-menu.tsx` | Sidebar items for Questions, Progress, Drills, Plans, and the current draft status panel |
| `apps/web/src/app/components/mockData.ts` | Mock grading logic and canned feedback data |

## API Importer Modules

| File | Purpose |
| --- | --- |
| `import-writing-questions-cli.ts` | CLI entrypoint with summary output and sanitized validation issue paths |
| `parse-import-writing-questions-args.ts` | Built-in Node args parsing for `--input`, `--apply`, `--source-name`, and `--collection` |
| `load-writing-question-import-config.ts` | MongoDB env/config loading with safe defaults |
| `parse-writing-question-import-file.ts` | Local JSON reader for arrays or `{ records: [...] }` |
| `normalize-writing-question-record.ts` | Task/type/title/prompt normalization and validation |
| `create-writing-question-content-hash.ts` | Deterministic SHA-256 hash for importer dedupe |
| `build-writing-question-document.ts` | Draft-only MongoDB document mapper |
| `writing-question-repository.ts` | MongoDB collection reads and unordered bulk upserts |
| `ensure-writing-question-indexes.ts` | Unique `contentHash` and `{ task, status }` indexes |
| `run-writing-question-import.ts` | Dry-run/apply orchestration |

## UI Stack

- React 18 on Vite 6 in `apps/web`.
- TanStack Router file-based routing for app section URLs.
- Tailwind CSS v4 via `@tailwindcss/vite`.
- Radix UI primitives under `apps/web/src/app/components/ui/`.
- shadcn-style component wrappers.
- lucide-react icons.
- Recharts for charts.
- Motion, React Hook Form, MUI, and other UI packages are present in dependencies, but the current app scan shows the main demo does not rely on every package equally.

## Styling Stack

| File | Role |
| --- | --- |
| `apps/web/src/styles/index.css` | Import order for the styling pipeline |
| `apps/web/src/styles/fonts.css` | Empty placeholder in the current bundle |
| `apps/web/src/styles/tailwind.css` | Tailwind import + source scan |
| `apps/web/src/styles/theme.css` | Live design tokens and base rules |

## Important Build Facts

- Root build command: `pnpm run build` -> `turbo run build`.
- Root dev command: `pnpm run dev` -> `turbo run dev`.
- Required Node version: `>=20.19`.
- Local web dev port: `9000`.
- Local API default port: `9001`.
- Root typecheck command: `pnpm run typecheck`.
- API importer test command: `pnpm --filter @ielts-writing-ai-grader/api test:writing-questions-importer`.
- API importer dry-run command: `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file>`.
- API importer write command: add `--apply`.
- Web output directory: `apps/web/dist/`.
- API output directory: `apps/api/dist/`.
- Contracts output directory: `packages/contracts/dist/`.
- No root lint or root test script is defined yet.
- No deploy config or CI config exists in the repo snapshot.

## Current Risks

- Mock grading is randomized, so repeated submits can produce different bands and error counts.
- Results are not tied to persisted user history.
- Progress and drills are demo data, not analytics derived from essay input.
- `apps/web/vite.config.ts` includes a custom `figma:asset/*` resolver, but the referenced asset directory is absent.
- `release-manifest.json` is large and should be treated as generated metadata unless a later workflow proves otherwise.
- `apps/api` is a scaffold only; `/grading` validates shape and returns a placeholder response.
- Imported writing questions are draft-only and not consumed by the web app.
- Real source exports and Atlas connection values must stay local.

## High-Signal File Notes

- `apps/web/src/app/app-shell.tsx` owns selected question and current grading result state.
- `apps/web/src/app/app-flow-context.tsx` exposes shell state and flow actions to route components.
- `apps/web/src/app/app-section-routes.ts` maps visible sections and internal writing-flow screens to URL paths.
- `apps/web/src/routes/*.tsx` render app sections through TanStack Router file routes.
- `apps/web/src/app/components/app-sidebar-menu.tsx` owns the top-level navigation presentation.
- `apps/web/src/app/components/question-selection.tsx` is the initial writing flow screen.
- `apps/web/src/app/components/EssaySubmission.tsx` receives the selected prompt and disables submit until prompt and essay text exist.
- `apps/web/src/app/components/GradingResults.tsx` shows the result-first experience after submit.
- `apps/web/src/app/components/ErrorTracking.tsx` and `apps/web/src/app/components/DrillExercises.tsx` are self-contained demo modules.
- `apps/web/src/styles/theme.css` is the active runtime theme source, not `default_shadcn_theme.css`.
- `packages/contracts/src/grading-contracts.ts` is the shared boundary for the placeholder API grading payload.
- `apps/api/src/writing-question-importer/run-writing-question-import.ts` is the importer orchestration boundary.
- `apps/api/src/writing-question-importer/writing-question-repository.ts` is the MongoDB persistence boundary for draft question records.

## Open Questions

- Should `release-manifest.json` stay tracked as a generated artifact or be documented as external metadata only?
- Should the missing `src/assets` directory be created in a future cleanup pass?
- Should the web app start calling the API scaffold, or should mock grading stay fully client-side until the real service exists?
