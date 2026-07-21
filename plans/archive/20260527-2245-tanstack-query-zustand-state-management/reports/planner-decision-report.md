# Planner Decision Report - Query And Zustand Split

## Decision

Use TanStack React Query only for API-backed server state. Use Zustand only for client-local writing flow state.

## Why

- Current manual fetch state repeats loading/error/cache logic.
- Current AppFlow context stores cross-route state that fits Zustand.
- Mixing API responses into Zustand would duplicate React Query cache and create stale-state bugs.
- Persisting essays by default creates privacy risk.

## Chosen Scope

- Add React Query provider and reusable query options.
- Convert question list and writing guide reads to `useQuery`.
- Convert essay grading submit to `useMutation`.
- Move selected question and grading result to Zustand.
- Keep form sections, timer, vocabulary search, image modal, and filters local unless code becomes awkward.

## Not In Scope

- Auth.
- Essay history persistence.
- Payment state.
- Offline persistence.
- React Query SSR/dehydration.
- New backend endpoints.

## Validation

- Run web typecheck.
- Run root typecheck.
- Run web build or root build if env allows.
- Manual smoke test `/questions -> /submit -> /results` with API running.

## Unresolved Questions

- Include React Query Devtools now? Default plan: include only if developer debugging value outweighs package noise.
