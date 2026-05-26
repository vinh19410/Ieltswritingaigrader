# Code Standards

Last updated: 2026-05-26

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
| App shell | TanStack Router root route renders a sidebar shell with transient flow state |
| Feature views | Self-contained presentational components |
| Mock data | Local helper module with canned/demo data |
| API scaffold | Small Hono server with explicit placeholder responses |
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
- Keep selected question and grading result state transient until persistence is explicitly added.
- Avoid adding new `any` usage.
- Keep mock/demo data isolated in helper modules.
- If data becomes real, replace the mock layer with a clearly named service or API module.
- Keep imported writing questions draft-only until a review/publish flow exists.
- Do not make random results look deterministic in docs or UI copy.

## Styling Standards

- Treat `apps/web/src/styles/theme.css` as the active token source.
- Preserve the neutral light/dark palette and the 0.625rem radius baseline.
- Use existing CSS variables for color and spacing decisions.
- Keep Tailwind utilities as the main layout tool.
- Use explicit status colors only where the UI already uses them.

## Dependency Standards

- Prefer existing stack pieces first: React, Vite, Tailwind v4, Radix, lucide-react, Recharts, Hono, and Zod.
- Use the official MongoDB driver for API-local Atlas access; do not add Mongoose unless a later data model needs it.
- Add dependencies only when a real runtime need exists.
- Do not assume every dependency in `package.json` is part of the active app surface.
- Use `pnpm` from the repo root for install and workspace task commands.
- Keep the root Node engine aligned with frontend dependency requirements; current floor is Node `>=20.19`.
- Keep workspace orchestration dependencies at the root and app/package runtime dependencies in their owning workspace.
- TanStack Router packages belong to `apps/web`; keep the Vite plugin before React in `apps/web/vite.config.ts`.

## Current Code Quality Notes

- `apps/web` enables `strictNullChecks` because TanStack Router requires it.
- `generateMockGrading` uses `Math.random`, so its output changes across runs.
- Some feature files are large enough that future cleanup could split them.
- The repo has build and typecheck scripts, plus an API-local importer test script. There is still no root lint or root test script.

## What To Avoid

- Do not document fake backend behavior as live functionality.
- Do not add plan references in code comments or file names.
- Do not assume upload, auth, payments, or persistence exist.
- Do not expose imported sample answers or raw payloads through public routes without explicit rights and publish workflow.

## Open Questions

- Should the repo introduce a type model for grading results before any backend work?
- Should large feature components be modularized in a future cleanup pass?
- Should lint and test tooling be added now that the workspace has a root task graph?
