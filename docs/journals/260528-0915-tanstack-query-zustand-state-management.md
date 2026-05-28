---
date: 2026-05-28
type: journal
topic: tanstack-query-zustand-state-management
---

# TanStack Query + Zustand State Management

## Context

Executed the TanStack Query + Zustand split for the web app. React Query now owns server state for writing questions, writing guide, and grading submission; Zustand owns the local writing-flow state only.

## What Changed

- Wrapped the app in `QueryClientProvider` in `apps/web/src/main.tsx:2-12`.
- Set query defaults in `apps/web/src/app/query-client.ts:1-13` to avoid focus refetch churn and keep mutations non-retrying.
- Centralized server-state options in `apps/web/src/app/server-state-query-options.ts:1-30` so question/guide fetches share the same contract.
- Replaced the flow context with `useAppFlowStore` in `apps/web/src/app/app-flow-store.ts:1-28`.
- Kept `selectedQuestion` and the displayable grading result in Zustand, but stripped `essay` before storing the result so the store never holds user essay text.
- In `apps/web/src/routes/submit.tsx:13-53`, used `useMutation` plus a `pendingEssayRef` and `gcTime: 0` so the essay payload stays transient and does not sit in mutation cache.
- Routed `/questions` to `/submit` and `/results` through store actions in `apps/web/src/routes/questions.tsx:10-20` and `apps/web/src/routes/results.tsx:9-32`.
- Closed a public data boundary issue by filtering `GET /writing-questions` and guide lookup/write-back to `status: "published"` only, so importer drafts are not exposed.

## Verification

- `pnpm --filter @ielts-writing-ai-grader/web typecheck`
- `pnpm --filter @ielts-writing-ai-grader/web build`
- `pnpm --filter @ielts-writing-ai-grader/api typecheck`
- `pnpm run typecheck`
- `pnpm run build`
- `pnpm --filter @ielts-writing-ai-grader/api exec tsc -p tsconfig.json && node --test apps/api/dist/writing-questions/*.test.js`
- Vite served `/questions` in the browser smoke path, but the in-app browser backend was unavailable.
- Full API smoke still needs the required env values, so that last step was not runnable in-browser here even though the commands themselves passed.

## Decisions

- React Query owns API state, not Zustand. Mixing the two would have made cache behavior opaque and leaked server concerns into the flow store.
- The grading payload stays in a ref until mutation time. I rejected pushing it through Zustand or mutation cache because both create unnecessary retention risk.
- Local fallback question/guide data stays in place. Removing it would have made the flow brittle for a change that was really about state boundaries, not product behavior.
- Public question reads are published-only. Imported draft records need an explicit review/publish workflow before the web can consume them.

## Next

- Keep the query/store split as the default pattern for new web features.
- Re-run browser/API smoke with the correct env values when the backend target is available.
- Watch for any future state field that tries to smuggle essay content into client storage.
- Build the question review/publish workflow before relying on imported question-bank records in production.

## Open Questions

None.
