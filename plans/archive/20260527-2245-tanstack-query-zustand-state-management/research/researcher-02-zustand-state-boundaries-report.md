# Researcher 02 Report - Zustand Local State Boundaries

## Scope

Research how to apply Zustand for local client state without duplicating server API state.

## Sources

- Zustand docs: https://zustand.docs.pmnd.rs/getting-started/introduction
- Zustand TypeScript guide: https://zustand.docs.pmnd.rs/guides/typescript
- Zustand persist middleware: https://zustand.docs.pmnd.rs/integrations/persisting-store-data
- Zustand repository README: https://github.com/pmndrs/zustand

## Key Findings

- Zustand stores can be consumed directly with hooks. No provider is required for normal global client state.
- Selectors reduce rerenders by subscribing components to only the needed store slice.
- TypeScript stores commonly use `create<State>()((set, get) => ...)`.
- Middleware such as `devtools` and `persist` is optional.
- Persisted stores hydrate asynchronously depending on storage. UI must handle that if used.
- Local storage is not appropriate by default for sensitive essay content or grading feedback.

## Project State Boundary

Server state:

- Writing questions list from `GET /writing-questions`
- Writing guide from `GET /writing-questions/:id/writing-guide`
- Grading submit result from `POST /grading`

Local state:

- Selected question in current writing flow
- Last grading result for route handoff to `/results`
- Draft route flow reset behavior
- Component-only UI state: active task tab, page offset, form sections, timer, vocabulary search, image zoom

## Recommended Store Shape

Use a single focused flow store first:

```ts
type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setGradingResult: (result: GradingResult) => void;
  clearGradingResult: () => void;
  resetFlow: () => void;
};
```

Do not put query responses, loading flags, or API errors in this store.

## Implementation Notes

- Add `zustand`.
- Create `apps/web/src/app/app-flow-store.ts`.
- Remove or retire `apps/web/src/app/app-flow-context.tsx` after route consumers migrate.
- Keep `EssaySubmission` form sections local unless a deliberate draft persistence feature is requested.
- Avoid `persist` for essays and grading result. If persistence is desired later, ask user first and store only non-sensitive metadata.

## Unresolved Questions

- Should selected question survive a browser reload? Current recommendation: no, unless user explicitly requests draft persistence.
