# Code Standards

Last updated: 2026-05-23

## Purpose

These standards describe the current codebase shape and the conventions to preserve when editing this repo. They reflect the existing Figma Make export, not an aspirational architecture.

## File And Folder Conventions

- Use kebab-case for new file names.
- Keep feature code in `src/app/components/` unless it is a reusable primitive.
- Keep shared UI primitives in `src/app/components/ui/`.
- Keep global styling in `src/styles/`.
- Keep docs in `docs/`.

## Current Structure Pattern

| Area | Pattern |
| --- | --- |
| App shell | One top-level `App` component with tab state |
| Feature views | Self-contained presentational components |
| Mock data | Local helper module with canned/demo data |
| Styling | Tailwind v4 plus CSS variables in theme CSS |
| Components | Radix-based wrappers with `cn` helpers |

## Component Standards

- Prefer small, focused components.
- Keep feature views prop-driven when possible.
- Keep local state close to the interaction that needs it.
- Use Radix primitives and existing wrappers before adding new UI libraries.
- Keep button, card, tabs, badge, and form controls consistent with the current shadcn-style wrappers.

## State And Data Standards

- Keep app state shallow unless persistence is required.
- Avoid adding new `any` usage.
- Keep mock/demo data isolated in helper modules.
- If data becomes real, replace the mock layer with a clearly named service or API module.
- Do not make random results look deterministic in docs or UI copy.

## Styling Standards

- Treat `src/styles/theme.css` as the active token source.
- Preserve the neutral light/dark palette and the 0.625rem radius baseline.
- Use existing CSS variables for color and spacing decisions.
- Keep Tailwind utilities as the main layout tool.
- Use explicit status colors only where the UI already uses them.

## Dependency Standards

- Prefer existing stack pieces first: React, Vite, Tailwind v4, Radix, lucide-react, Recharts.
- Add dependencies only when a real runtime need exists.
- Do not assume every dependency in `package.json` is part of the active app surface.

## Current Code Quality Notes

- `App.tsx` currently uses `any` for grading state.
- `generateMockGrading` uses `Math.random`, so its output changes across runs.
- Some feature files are large enough that future cleanup could split them.
- The repo has no lint/test script, so code review and build checks are the main verification tools today.

## What To Avoid

- Do not document fake backend behavior as live functionality.
- Do not add plan references in code comments or file names.
- Do not invent config files or scripts that are not present.
- Do not assume upload, auth, payments, or persistence exist.

## Open Questions

- Should the repo introduce a type model for grading results before any backend work?
- Should large feature components be modularized in a future cleanup pass?
- Should the team standardize on a single package manager and document it here?
