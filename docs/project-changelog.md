# Project Changelog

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
