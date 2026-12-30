# Code Standards

Last updated: 2026-07-21

## Purpose

These standards describe the current codebase shape and the conventions to preserve when editing this repo. They reflect the existing Figma Make export plus the pnpm/Turborepo workspace scaffold.

## File And Folder Conventions

- Use kebab-case for new file names.
- Keep web feature code in `apps/web/src/app/components/` unless it is a reusable primitive.
- Keep shared UI primitives in `apps/web/src/app/components/ui/`.
- Keep global styling in `apps/web/src/styles/`.
- Keep API HTTP handling in `apps/api/src/`.
- Keep API-local importer code in `apps/api/src/writing-question-importer/`.
- Keep shared request/response contracts in `packages/contracts/src/`.
- Keep docs in `docs/`.

## Current Structure Pattern

| Area | Pattern |
| --- | --- |
| App shell | TanStack Router root route renders a sidebar shell and reads transient normal-flow state plus browser-persisted Full Test demo state |
| Feature views | Self-contained presentational components |
| Mock data | Local helper module with canned/demo data |
| Server state | TanStack Query query option helpers own API read keys and mutation lifecycle |
| Flow state | Zustand owns selected question, displayable latest grading result fields, and Full Test pair/timer/live-draft/violation/result demo state; custom file selection stays component-local |
| API | NestJS server with contracts, MongoDB access, writing questions, writing guides, and grading |
| API importer | Small NodeNext modules with sanitized CLI summary output and MongoDB behind explicit apply mode |
| Shared contracts | Zod schemas with inferred TypeScript types |
| Styling | Tailwind v4 plus CSS variables in theme CSS |
| Components | Radix-based wrappers with `cn` helpers |
| Routing | File routes live in `apps/web/src/routes/`; `routeTree.gen.ts` is generated |

## Component Standards

- Prefer small, focused components.
- Keep feature views prop-driven when possible.
- Keep local state close to the interaction that needs it.
- Use Radix primitives and existing wrappers before adding new UI libraries.
- Keep button, card, tabs, badge, and form controls consistent with the current shadcn-style wrappers.

## State And Data Standards

- Keep app state shallow unless persistence is required.
- Keep selected question and normal grading result state transient in `/results`; saved submission-detail replay lives in the API/history layer.
- Use TanStack Query for API reads, cache state, request cancellation, loading, errors, and grading mutation lifecycle.
- Use Zustand only for local cross-route writing-flow state.
- Keep normal standalone essay draft text in component state. Full Test live drafts are the explicit browser-persisted exam-recovery exception; do not broaden that persistence boundary without a product decision.
- Keep custom file selection and upload state in component state. Raw uploaded files stay out of Zustand and browser storage; only trimmed revision text or display-safe results may cross into the flow store when needed.
- Keep raw API responses out of Zustand; strip essay text before storing the displayable result needed by `/results`.
- Treat the Full Test setup/session pair, live drafts, proctor violation count, and display-safe result/error state as a browser-persisted demo flow, not durable history or server-verified invigilation.
- Keep file-grading extraction bounded: normal essays cap at 5000 chars, file-based extracted essays cap at 8000 chars.
- Avoid adding new `any` usage.
- Keep mock/demo data isolated in helper modules.
- If data becomes real, replace the mock layer with a clearly named service or API module.
- Keep imported writing questions draft-only until a review/publish flow exists.
- Public question and guide API reads must filter to `status: "published"`; never expose importer drafts directly.
- Treat `packages/contracts/src/grading-contracts.ts` as the shared boundary for both normal grading and Full Test grading request/response shapes.
- `POST /grading/full-test` reserves 2 credits with `@QuotaCost(2)`; do not document it as a single-credit operation.
- Preserve the Full Test per-task `no_response` union and Task 2-double-weighted Overall calculation when changing grading/results code.
- Do not make random results look deterministic in docs or UI copy.

## Styling Standards

- Treat `apps/web/src/styles/theme.css` as the active token source.
- Preserve the neutral light/dark palette and the 0.625rem radius baseline.
- Use existing CSS variables for color and spacing decisions.
- Keep Tailwind utilities as the main layout tool.
- Use explicit status colors only where the UI already uses them.

## Dependency Standards

- Prefer existing stack pieces first: React, Vite, Tailwind v4, Radix, lucide-react, Recharts, TanStack Router, TanStack Query, Zustand, NestJS, MongoDB, OpenAI, and Zod.
- The API grading upload flow already uses `multer` memory uploads and `mammoth`; keep the upload limits tight and avoid introducing permanent file storage unless the product explicitly changes.
- Use the official MongoDB driver for API-local Atlas access; do not add Mongoose unless a later data model needs it.
- Add dependencies only when a real runtime need exists.
- Do not assume every dependency in `package.json` is part of the active app surface.
- Use `pnpm` from the repo root for install and workspace task commands.
- Keep the root Node engine aligned with workspace dependency requirements; current floor is Node `>=22.13`.
- A package script that Turborepo runs (`build`, `typecheck`, `test`, `dev`) must not build another package: `^build` already did, and a second build rewrites files that parallel tasks are reading. `scripts/test/workspace-build-order.test.mjs` checks this. Outside Turborepo, add `...` to the pnpm filter to build the dependencies first: `pnpm --filter @writebuddy/web... build`.
- Keep workspace orchestration dependencies at the root and app/package runtime dependencies in their owning workspace.
- TanStack Router packages belong to `apps/web`; keep the Vite plugin before React in `apps/web/vite.config.ts`.

## Current Code Quality Notes

- `apps/web` enables `strictNullChecks` because TanStack Router requires it.
- The web writing flow calls the API for grading, and tracking progress is derived from persisted grading data; drills still use static/demo data.
- Some feature files are large enough that future cleanup could split them.
- The repo has build, typecheck, and root Playwright E2E scripts, plus API-local test scripts. There is still no root lint script.

## What To Avoid

- Do not document fake backend behavior as live functionality.
- Do not add plan references in code comments or file names.
- Do not assume the `/results` screen is durable history; auth exists but still needs production-hardening context.
- Do not assume file uploads are stored permanently; the custom file path is transient and raw uploads are not persisted.
- Do not expose imported sample answers or raw payloads through public routes without explicit rights and publish workflow.

## Open Questions

- Should the repo introduce a separate web-facing grading-result contract that omits essay text?
- Should large feature components be modularized in a future cleanup pass?
- Should lint tooling and first E2E specs be added now that the workspace has a root task graph?
