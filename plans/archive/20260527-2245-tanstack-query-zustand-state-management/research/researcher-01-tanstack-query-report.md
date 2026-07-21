# Researcher 01 Report - TanStack Query Server State

## Scope

Research TanStack React Query for server API state in the IELTS Writing AI Grader web app.

## Sources

- TanStack Query React overview: https://tanstack.com/query/latest/docs/framework/react/overview
- TanStack Query React quick start: https://tanstack.com/query/latest/docs/framework/react/quick-start
- TanStack Query important defaults: https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults
- TanStack Query query options: https://tanstack.com/query/latest/docs/framework/react/guides/query-options
- TanStack Query invalidations from mutations: https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations

## Key Findings

- `QueryClientProvider` should wrap the React tree once, near `RouterProvider`.
- Server state should be modeled with stable query keys and typed query functions.
- Current default `staleTime` is aggressive. Data is stale immediately unless configured.
- Query cache garbage collection default is 5 minutes after unused queries.
- Browser queries retry failed requests by default. This is useful for transient API failure but may be noisy for OpenAI grading endpoints.
- Query functions can receive an abort signal. Fetchers should accept `signal?: AbortSignal`.
- Query options are reusable. A query-options module keeps route/component code small.
- Mutations should own submit lifecycle. Side effects like toast and navigation belong in component callbacks.
- Mutation success can update local state and optionally invalidate related queries.

## Project Implications

- `fetchWritingQuestions` and `fetchWritingGuide` are server state. Move component loading/error/cache logic to React Query.
- `submitForGrading` is a mutation. Do not store mutation loading in Zustand.
- Question lists are mostly stable. Use a longer `staleTime` such as 5 minutes.
- Writing guides are generated/cached by API. Use a longer `staleTime` such as 30 minutes.
- Avoid React Query for essay draft, selected question, sidebar UI state, timer, and local form state.
- Keep API responses typed from `@ielts-writing-ai-grader/contracts`.

## Recommended Query Shape

- `["writing-questions", { task, type, limit, offset }]`
- `["writing-guide", questionId]`
- `useMutation({ mutationFn: submitForGrading })`

## Implementation Notes

- Add `@tanstack/react-query`.
- Add `@tanstack/react-query-devtools` only if useful in development and gated behind `import.meta.env.DEV`.
- Create `apps/web/src/app/query-client.ts`.
- Create `apps/web/src/app/server-state-query-options.ts`.
- Update `apps/web/src/app/api-client.ts` to support `AbortSignal` and parse unknown API errors safely.

## Unresolved Questions

- Should React Query Devtools be included in app dependency now, or skipped until debugging need appears?
