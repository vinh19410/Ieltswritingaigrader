# Scout 01 Report - Current State Usage

## Scope

Scout current React state, fetch usage, and affected files for applying TanStack Query and Zustand.

## Current Architecture

- `apps/web/src/main.tsx` mounts `RouterProvider` only.
- `apps/web/src/router.tsx` creates TanStack Router from generated route tree.
- `apps/web/src/app/app-shell.tsx` owns selected question, grading result, and grading loading with React `useState`.
- `apps/web/src/app/app-flow-context.tsx` exposes flow state/actions to route components.
- `apps/web/src/app/api-client.ts` contains three fetchers: questions, writing guide, grading.
- `apps/web/src/app/components/question-selection.tsx` manually manages loading, error, pagination data, and calls `fetchWritingQuestions`.
- `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` manually manages guide loading/error and uses a `Map` ref cache.
- `apps/web/src/app/components/EssaySubmission.tsx` keeps form sections local.

## Server State Candidates

- `fetchWritingQuestions` in `question-selection.tsx`
- `fetchWritingGuide` in `writing-guide-panel.tsx`
- `submitForGrading` in `app-shell.tsx`

## Local State Candidates

- `selectedQuestion`
- `gradingResult`
- `activeTask`, `activeType`, `offset`
- Essay form sections
- Timer seconds/running state
- Vocabulary query and direction
- Image zoom modal state

## File Size Notes

- `question-selection.tsx`: 268 lines, touched by server-state migration. Consider extracting query hook/filter constants or pagination helpers.
- `writing-guide-panel.tsx`: 322 lines, touched by server-state migration. Consider moving static guide sections to separate module if file still grows.
- `GradingResults.tsx`: 233 lines, likely not required for this task unless result types are aligned.

## Docs Drift

- `README.md` says API is NestJS and current source confirms NestJS.
- `docs/system-architecture.md` and `docs/codebase-summary.md` still mention Hono scaffold and mock grading in places. Implementation should update docs after migration.

## Unresolved Questions

- Should docs cleanup correct the older Hono/mock statements in same implementation PR, or only document the state-management changes?
