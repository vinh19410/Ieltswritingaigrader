# Codebase Summary

Last updated: 2026-06-15

## Snapshot

This repo is a pnpm/Turborepo workspace for an IELTS Writing AI Grader prototype. The live product behavior is a Vite/React web app with TanStack Router for URL-backed sections, TanStack Query for server state, and Zustand for memory-only writing-flow state. The API is a NestJS service with MongoDB-backed published writing questions, email lead capture, and a server-side grading path; the web app calls it for writing questions, writing guides, grading, and email signup. The web app falls back to local question/guide UI when requests fail. Importer drafts stay hidden from public question reads. Email leads are captured via modal (post-grading) and inline form (quota-blocked). There is still no user auth, essay-history persistence, upload pipeline, or deployment adapter.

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
| `apps/web/src/app/query-client.ts` | TanStack Query client defaults |
| `apps/web/src/app/server-state-query-options.ts` | Shared query option helpers for writing questions and writing guides |
| `apps/web/src/app/app-flow-store.ts` | Zustand store for selected question and displayable latest grading result |
| `apps/web/src/app/api-client.ts` | HTTP client for writing questions, writing guide, and grading requests |
| `apps/web/src/router.tsx` | TanStack Router instance and router type registration |
| `apps/web/src/routeTree.gen.ts` | Generated TanStack file route tree; do not hand-edit |
| `apps/web/src/routes/` | File-based section routes for Questions, Submit, Results, Progress, Drills, and Plans |
| `apps/web/src/app/App.tsx` | Thin app wrapper rendered by the root route |
| `apps/web/src/app/app-shell.tsx` | Sidebar shell host and transient essay flow state |
| `apps/web/src/app/components/app-sidebar-menu.tsx` | Top-level sidebar navigation for visible app sections |
| `apps/web/src/app/components/` | Feature views, question data, mock data, and local UI primitives |
| `apps/web/src/styles/` | Tailwind v4 + theme CSS |
| `apps/api/src/main.ts` | NestJS bootstrap with CORS and the API server entry point |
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
6. `/questions` loads published Task 1 and Task 2 prompts through React Query, then falls back to local question cards if the API is unavailable.
7. Selecting a question stores it in Zustand and navigates to `/submit`.
8. `/submit` uses a React Query mutation to POST grading input to the API and stores displayable grading fields in Zustand before navigating to `/results`.
9. The writing guide panel loads per-question guidance through React Query and falls back to generic Task 1 or Task 2 guidance when the API request fails.
10. Results, Progress, Drills, and Plans sections render static or locally generated demo content.

## Core Feature Modules

| File | Purpose |
| --- | --- |
| `apps/web/src/app/components/question-selection.tsx` | Question-first prompt selection screen with API fallback cards |
| `apps/web/src/app/components/writing-questions.ts` | Shared Task 1 and Task 2 question definitions plus fallback prompts |
| `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` | Per-question writing guide panel with API and generic fallback states |
| `apps/web/src/app/components/EssaySubmission.tsx` | Task selector, prompt input, essay textarea, submit button, and grading mutation trigger |
| `apps/web/src/app/components/GradingResults.tsx` | Overall band, per-criterion cards, error examples, drill CTA, email capture modal trigger |
| `apps/web/src/app/components/ErrorTracking.tsx` | Static Recharts dashboard for progress and error distribution |
| `apps/web/src/app/components/DrillExercises.tsx` | Local multiple-choice practice flow with score tracking |
| `apps/web/src/app/components/SubscriptionPlans.tsx` | Static B2C/B2B pricing cards |
| `apps/web/src/app/components/app-sidebar-menu.tsx` | Sidebar items for Questions, Progress, Drills, Plans, and the current draft status panel |
| `apps/web/src/app/components/email-capture-modal.tsx` | Modal form for email signup, triggered post-grading |
| `apps/web/src/app/components/email-capture-inline.tsx` | Inline email form, triggered on quota-blocked view |
| `apps/web/src/app/hooks/use-email-capture.ts` | React hook for email capture mutations and state |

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

## API Email Leads Module

| File | Purpose |
| --- | --- |
| `apps/api/src/email-leads/email-leads.controller.ts` | Public POST /email-leads endpoint handler |
| `apps/api/src/email-leads/email-leads.service.ts` | MongoDB upsert logic with deduplication on email field |
| `apps/api/src/email-leads/email-leads.module.ts` | NestJS module definition for email-leads feature |
| `apps/api/src/email-leads/email-lead.schema.ts` | Mongoose schema with unique index on email |

## UI Stack

- React 18 on Vite 6 in `apps/web`.
- TanStack Router file-based routing for app section URLs.
- TanStack React Query for writing-question reads, writing-guide reads, and grading mutation lifecycle.
- Zustand for memory-only writing-flow state.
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
- API importer test command: `pnpm --filter @writebuddy/api test:writing-questions-importer`.
- API importer dry-run command: `pnpm --filter @writebuddy/api import:writing-questions -- --input <file>`.
- API importer write command: add `--apply`.
- Web output directory: `apps/web/dist/`.
- API output directory: `apps/api/dist/`.
- Contracts output directory: `packages/contracts/dist/`.
- No root lint or root test script is defined yet.
- No deploy config or CI config exists in the repo snapshot.

## Current Risks

- Server-side grading still depends on configured runtime services and is not a production launch guarantee.
- Browser results are not tied to persisted user history.
- Progress and drills are demo data, not analytics derived from essay input.
- `apps/web/vite.config.ts` includes a custom `figma:asset/*` resolver, but the referenced asset directory is absent.
- `release-manifest.json` is large and should be treated as generated metadata unless a later workflow proves otherwise.
- The API is live but still needs production hardening before shipping.
- Email leads are captured but not yet integrated with a marketing automation or CRM backend.
- Imported writing questions are draft-only and hidden from public web reads until a publish workflow exists.
- Real source exports and Atlas connection values must stay local.

## High-Signal File Notes

- `apps/web/src/app/query-client.ts` sets the TanStack Query defaults for retries and focus refetching.
- `apps/web/src/app/server-state-query-options.ts` centralizes query keys and fetchers for server state.
- `apps/web/src/app/app-flow-store.ts` owns only the selected question and displayable grading result fields; essay text is stripped before storage.
- `apps/web/src/app/api-client.ts` is the single HTTP client for writing-question, writing-guide, grading, and email-leads requests.
- `apps/web/src/app/app-shell.tsx` reads flow state and maps internal routes to sidebar highlighting.
- `apps/web/src/app/app-section-routes.ts` maps visible sections and internal writing-flow screens to URL paths.
- `apps/web/src/routes/*.tsx` render app sections through TanStack Router file routes.
- `apps/web/src/app/components/app-sidebar-menu.tsx` owns the top-level navigation presentation.
- `apps/web/src/app/components/question-selection.tsx` is the initial writing flow screen.
- `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` shows API-backed guidance and generic fallbacks when the request fails.
- `apps/web/src/app/components/question-selection.tsx` shows API-backed prompts and fallback cards when the question query fails.
- `apps/web/src/app/components/EssaySubmission.tsx` receives the selected prompt and disables submit until prompt and essay text exist.
- `apps/web/src/app/components/GradingResults.tsx` shows the result-first experience after submit and triggers email capture modal for lead generation.
- `apps/web/src/app/components/email-capture-modal.tsx` and `apps/web/src/app/components/email-capture-inline.tsx` handle email signup in post-grading and quota-blocked contexts respectively.
- `apps/web/src/app/hooks/use-email-capture.ts` wraps email capture mutations with error handling and loading state.
- `apps/web/src/app/components/ErrorTracking.tsx` and `apps/web/src/app/components/DrillExercises.tsx` are self-contained demo modules.
- `apps/web/src/styles/theme.css` is the active runtime theme source, not `default_shadcn_theme.css`.
- `packages/contracts/src/grading-contracts.ts` is the shared boundary for the API grading payload.
- `apps/api/src/main.ts` bootstraps the NestJS API server.
- `apps/api/src/writing-questions/writing-questions.controller.ts`, `apps/api/src/grading/grading.controller.ts`, and `apps/api/src/email-leads/email-leads.controller.ts` expose the web-facing API routes.
- `apps/api/src/writing-questions/writing-questions.service.ts` filters public question reads to `status: "published"`.
- `apps/api/src/email-leads/email-leads.service.ts` handles MongoDB upsert with deduplication on unique email index.
- `apps/api/src/writing-question-importer/writing-question-repository.ts` is the MongoDB persistence boundary for draft question records.

## Open Questions

- Should `release-manifest.json` stay tracked as a generated artifact or be documented as external metadata only?
- Should the missing `src/assets` directory be created in a future cleanup pass?
- Should the current API grading path become the production boundary after hardening?
