# Phase 01 - Install And Wire Providers

## Context links

- Parent plan: [plan.md](plan.md)
- Research: [TanStack Query report](research/researcher-01-tanstack-query-report.md)
- Files: `apps/web/package.json`, `pnpm-lock.yaml`, `apps/web/src/main.tsx`

## Overview

- Date: 2026-05-27
- Priority: P2
- Implementation status: Done
- Review status: Done
- Description: Add dependencies and mount React Query provider once at web app bootstrap.

## Key Insights

- `main.tsx` currently renders only `RouterProvider`.
- Provider belongs above router so every route can use query hooks.
- Query client config should be centralized and boring.

## Requirements

- Add `@tanstack/react-query` to `apps/web`.
- Add `zustand` to `apps/web`.
- Decide on `@tanstack/react-query-devtools`.
- Create a query client module with sensible defaults.
- Do not alter generated `routeTree.gen.ts`.

## Architecture

`main.tsx` wraps router with `QueryClientProvider`. Query defaults live in `apps/web/src/app/query-client.ts`.

## Related code files

- Modify: `apps/web/package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `apps/web/src/main.tsx`
- Create: `apps/web/src/app/query-client.ts`

## Implementation Steps

1. Run `pnpm --filter @ielts-writing-ai-grader/web add @tanstack/react-query zustand`.
2. If approved, add `@tanstack/react-query-devtools`; otherwise skip.
3. Create `query-client.ts` exporting a singleton `queryClient`.
4. Configure defaults:
   - queries: retry 1, refetchOnWindowFocus false or per-query staleTime.
   - mutations: no global retry for grading by default.
5. Wrap `RouterProvider` with `QueryClientProvider`.
6. If devtools added, render it only when `import.meta.env.DEV`.

## Todo list

- [x] Install dependencies in web workspace.
- [x] Create query client module.
- [x] Wrap router with provider.
- [x] Skip devtools until a debugging need appears.

## Success Criteria

- App still boots.
- `pnpm --filter @ielts-writing-ai-grader/web typecheck` passes after later phases.
- No generated route files hand-edited.

## Risk Assessment

- Devtools can add package noise. Keep optional.
- Global refetch defaults can surprise users. Prefer explicit staleTime in query options.

## Security Considerations

- Do not log query payloads containing essay text.
- Do not persist query cache.

## Next steps

- Completed; next phase migrated API reads.
