# Phase 03 - Convert Grading Submit To Mutation

## Context links

- Parent plan: [plan.md](plan.md)
- Research: [TanStack Query report](research/researcher-01-tanstack-query-report.md)
- Files: `apps/web/src/app/app-shell.tsx`, `apps/web/src/app/api-client.ts`, `apps/web/src/routes/submit.tsx`

## Overview

- Date: 2026-05-27
- Priority: P2
- Implementation status: Done
- Review status: Done
- Description: Model essay grading submit as a React Query mutation.

## Key Insights

- Current `app-shell.tsx` keeps `isGrading` manually.
- `submitForGrading` posts sensitive essay content.
- Mutation loading/error state should stay in React Query.
- Successful result should be copied into local flow state for `/results`.

## Requirements

- Use `useMutation` for `submitForGrading`.
- Disable retries for grading mutation by default.
- Preserve toast error behavior.
- Preserve navigation to `/results` on success.
- Keep grading result typed by contracts.

## Architecture

Submit route or a small hook owns mutation:

1. `EssaySubmission` calls submit callback.
2. Mutation calls `submitForGrading`.
3. `onSuccess` writes result to Zustand flow store.
4. `onSuccess` navigates to `/results`.
5. `isPending` drives submit button loading.

## Related code files

- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/app-shell.tsx`
- Modify: `apps/web/src/routes/submit.tsx`
- Optional create: `apps/web/src/app/grading-mutation.ts`

## Implementation Steps

1. Keep `submitForGrading` as the only POST fetcher.
2. Create mutation options or inline `useMutation` in `SubmitRoute`.
3. Set `retry: false` for grading mutation.
4. Move toast error handling to mutation `onError`.
5. Move success result storage to Zustand store from Phase 04.
6. Pass `mutation.isPending` into `EssaySubmission`.

## Todo list

- [x] Add grading mutation.
- [x] Remove manual `isGrading` state.
- [x] Preserve user-facing error toast.
- [x] Navigate to results only after success.

## Success Criteria

- Submit button shows loading while mutation runs.
- Failed API request shows toast and stays on submit screen.
- Successful grading stores result and opens results screen.

## Risk Assessment

- If Phase 04 is not complete, result storage still depends on context. Sequence Phase 04 integration carefully.

## Security Considerations

- Do not retry grading automatically; repeated retries can resubmit essays and cost money.
- Do not persist essay text in query or Zustand storage.

## Next steps

- Completed; next phase moved cross-route local flow state from context to Zustand.
