# Codebase Summary

Last updated: 2026-05-23

## Snapshot

This repo is a Figma Make export for an IELTS Writing AI Grader SPA. The runtime is fully client-side. There is no backend, database, auth layer, upload pipeline, or deployment adapter in the current code.

## Repo Shape

| Path | Role |
| --- | --- |
| `index.html` | Single-page bootstrap shell |
| `package.json` | Scripts, dependencies, and peer dependency metadata |
| `vite.config.ts` | Vite plugins, `@` alias, and `figma:asset/*` resolver |
| `postcss.config.mjs` | Empty PostCSS hook for future plugins |
| `pnpm-workspace.yaml` | Workspace hint with a single root package |
| `src/main.tsx` | React mount point |
| `src/app/App.tsx` | Tabs shell and essay flow state |
| `src/app/components/` | Feature views, mock data, and local UI primitives |
| `src/styles/` | Tailwind v4 + theme CSS |
| `default_shadcn_theme.css` | Reference theme snapshot from the Figma Make bundle |
| `guidelines/Guidelines.md` | Placeholder guidance file, not active product docs |
| `release-manifest.json` | Large generated metadata bundle, separate from app runtime |

## Runtime Entry Flow

1. Browser loads `index.html`.
2. `index.html` imports `src/main.tsx`.
3. `src/main.tsx` mounts `App`.
4. `App` renders the five-tab shell.
5. The Submit tab collects essay text and prompt.
6. `generateMockGrading` returns a synthetic result.
7. Results, Progress, Drills, and Plans tabs render static or locally generated demo content.

## Core Feature Modules

| File | Purpose |
| --- | --- |
| `src/app/components/EssaySubmission.tsx` | Task selector, prompt input, essay textarea, submit button |
| `src/app/components/GradingResults.tsx` | Overall band, per-criterion cards, error examples, drill CTA |
| `src/app/components/ErrorTracking.tsx` | Static Recharts dashboard for progress and error distribution |
| `src/app/components/DrillExercises.tsx` | Local multiple-choice practice flow with score tracking |
| `src/app/components/SubscriptionPlans.tsx` | Static B2C/B2B pricing cards |
| `src/app/components/mockData.ts` | Mock grading logic and canned feedback data |

## UI Stack

- React 18 on Vite 6.
- Tailwind CSS v4 via `@tailwindcss/vite`.
- Radix UI primitives under `src/app/components/ui/`.
- shadcn-style component wrappers.
- lucide-react icons.
- Recharts for charts.
- Motion, React Hook Form, MUI, and other UI packages are present in dependencies, but the current app scan shows the main demo does not rely on every package equally.

## Styling Stack

| File | Role |
| --- | --- |
| `src/styles/index.css` | Import order for the styling pipeline |
| `src/styles/fonts.css` | Empty placeholder in the current bundle |
| `src/styles/tailwind.css` | Tailwind import + source scan |
| `src/styles/theme.css` | Live design tokens and base rules |

## Important Build Facts

- Build command: `vite build`.
- Dev command: `vite`.
- Output directory: `dist/`.
- No lint, test, or typecheck script is defined in `package.json`.
- No deploy config or CI config exists in the repo snapshot.

## Current Risks

- Mock grading is randomized, so repeated submits can produce different bands and error counts.
- Results are not tied to persisted user history.
- Progress and drills are demo data, not analytics derived from essay input.
- `vite.config.ts` includes a custom `figma:asset/*` resolver, but the referenced asset directory is absent.
- `release-manifest.json` is large and should be treated as generated metadata unless a later workflow proves otherwise.

## High-Signal File Notes

- `src/app/App.tsx` owns the active tab state and the current grading result.
- `src/app/components/EssaySubmission.tsx` disables submit until prompt and essay text exist.
- `src/app/components/GradingResults.tsx` shows the result-first experience after submit.
- `src/app/components/ErrorTracking.tsx` and `src/app/components/DrillExercises.tsx` are self-contained demo modules.
- `src/styles/theme.css` is the active runtime theme source, not `default_shadcn_theme.css`.

## Open Questions

- Should `release-manifest.json` stay tracked as a generated artifact or be documented as external metadata only?
- Should the repo keep the extra UI package dependencies that are not currently used?
- Should the missing `src/assets` directory be created in a future cleanup pass?
