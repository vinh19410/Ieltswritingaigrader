# Project Changelog

## 2026-06-07

- Added react-i18next with EN/VI locale support to the web app.
- Default locale is `vi`, persisted in localStorage under key `locale`.
- Language switcher added to AccountMenu dropdown (Globe icon, toggles EN↔VI).
- Created 12 locale JSON files (6 namespaces × 2 locales): common, nav, onboarding, tracking, submission, auth.
- Migrated all UI strings in: sidebar, landing page, onboarding wizard, tracking page, essay submission, grading results, submission history, leaderboard, question selection, quota views, error boundary, renewal banner, profile form, subscription card, user settings.
- IELTS question content, AI grading feedback, and NestJS error messages intentionally kept in English.

## 2026-05-28

- Added TanStack Query to the web app for writing-question reads, writing-guide reads, and grading mutation lifecycle.
- Added a memory-only Zustand writing-flow store for selected question and displayable latest grading result.
- Stripped essay text before storing grading result state in the browser flow store.
- Replaced the app flow context with route-level store actions and mutation handling.
- Preserved local question and writing-guide fallbacks when API requests fail.
- Filtered public writing-question and writing-guide API reads to published records only.
- Updated project docs for the React Query/Zustand state boundary and current NestJS API reality.

## 2026-05-26

- Added an API-local writing-question importer CLI for local JSON files.
- Added dry-run/apply modes, deterministic `contentHash` dedupe, draft-only MongoDB document mapping, and MongoDB index/upsert helpers.
- Added synthetic importer fixtures and focused Node test-runner coverage.
- Added MongoDB env placeholders in `.env.example`.
- Fixed the importer CLI so it loads MongoDB values from root `.env` and `apps/api/.env`.
- Documented importer commands, Atlas boundary, and draft-only safety constraints.

## 2026-05-24

- Hid Submit and Results from the sidebar while keeping `/submit` and `/results` as internal writing-flow routes.
- Redesigned the web app top-level menu from centered tabs to a responsive sidebar shell.
- Added a dedicated sidebar menu component for visible app sections.
- Updated project docs to reflect the sidebar-based app shell.
- Added a question-first writing flow so users choose an IELTS prompt before opening the submit form.
- Shared writing question definitions between the question list and submit form.
- Added TanStack Router file-based routes for Questions, Submit, Results, Progress, Drills, and Plans.
- Replaced app-level tab state with URL-backed section navigation while keeping essay/grading state transient.
- Updated the web Vite setup to generate `routeTree.gen.ts` and enabled `strictNullChecks` for router type support.
- Documented the Node `>=20.19` requirement introduced by the current TanStack Router packages.

## Open Questions

None.
