---
title: "Phase 3: Web paragraphFeedback wiring"
status: todo
---

# Phase 3: Web paragraphFeedback wiring

## Overview

`GradingParagraphFeedbackSection` (`apps/web/src/app/components/grading-paragraph-feedback-section.tsx`) already exists and is complete, but is imported nowhere (grep confirms only self-reference). Backend already produces + persists `paragraphFeedback` and it already flows into `GradingResults` via the `result` prop (used by live grading AND `submission-detail-view.tsx:27`). This phase wires the existing section into `GradingResults.tsx` so users see teacher-style per-paragraph comment+rewrite. `subCriteria` (0-10) is explicitly NOT surfaced.

## Files

- Modify: `apps/web/src/app/components/GradingResults.tsx` (import + render the section)
- Create: `apps/web/test/grading-results-paragraph-feedback.test.tsx`

Read-only context: `grading-paragraph-feedback-section.tsx` (renders `feedback` prop, returns `null` when empty; heading literal `Phân tích từng đoạn văn`). `result.paragraphFeedback` type = `GradingResult["paragraphFeedback"]` (`app-flow-store`).

## Web test runner (verified)

`pnpm --filter @writebuddy/web test` → `node --import tsx --test test/*.test.ts test/*.test.tsx src/app/components/*.test.ts`. No RTL/jsdom. Components are tested by `renderToStaticMarkup` from `react-dom/server` (pattern: `apps/web/test/result-actions-section.test.tsx`, `grading-full-essay-rewrite-section.test.tsx`). Place the new test in `apps/web/test/` with a `.test.tsx` extension (that glob IS included; `src/app/components/*.test.tsx` is NOT).

## Tests first (TDD)

Create `apps/web/test/grading-results-paragraph-feedback.test.tsx` following the `result-actions-section.test.tsx` harness (set `globalThis.React = React`, wrap in `I18nextProvider` if the `GradingResults` subtree reads i18n — check by attempting render; add the provider only if a translation hook throws).

Preferred approach — test the composition at the smallest honest seam. `GradingResults` is large (many subcomponents, `useId`, `useEffect`); a full static render may pull broad context. Two options, pick whichever renders cleanly:

- Option A (full render): `renderToStaticMarkup(<GradingResults result={mockResult} />)` with a minimal `mockResult` including `paragraphFeedback: [{paragraph:'overview', quote:'...', comment:'COMMENT_MARKER', rewrite:'REWRITE_MARKER'}]` plus the other required `GradingResult` fields (copy a fixture shape from an existing web test or the `app-flow-store` type). Assert markup includes `Phân tích từng đoạn văn`, `COMMENT_MARKER`, `REWRITE_MARKER`. Second case: `paragraphFeedback: []` → markup does NOT include `Phân tích từng đoạn văn` (section null-guard). Non-surfacing case: assert this change added no raw `subCriteria` numeric block.
- Option B (fallback if full render is impractical due to context deps): render `GradingParagraphFeedbackSection` directly with/without feedback (proves the presentational contract) AND add a static source-composition assertion — read `GradingResults.tsx` and assert it contains the import line and a `<GradingParagraphFeedbackSection` usage. Document why Option A was not used.

Run (expect RED before wiring): `pnpm --filter @writebuddy/web test`

## Implementation steps

1. In `GradingResults.tsx`, add import: `import { GradingParagraphFeedbackSection } from "./grading-paragraph-feedback-section";`
2. Render it inside the results grid (after `CriteriaTabsSection`, ~line 133), passing only `paragraphFeedback`:
   ```tsx
   <GradingParagraphFeedbackSection feedback={result.paragraphFeedback} />
   ```
   The component self-guards (`return null` when empty), so no conditional wrapper needed. It already declares `xl:col-span-2` for the grid.
3. Do NOT pass or render `subCriteria`. Do NOT modify the section component.

## Success criteria (verifiable)

- [ ] `GradingResults.tsx` imports and renders `GradingParagraphFeedbackSection` with `feedback={result.paragraphFeedback}`.
- [ ] Test: non-empty `paragraphFeedback` → markup contains `Phân tích từng đoạn văn` + comment + rewrite text.
- [ ] Test: empty `paragraphFeedback` → heading absent (null-guard).
- [ ] No `subCriteria` numeric UI added by this change.
- [ ] `pnpm --filter @writebuddy/web test` passes (existing web tests stay green).

## Risk & rollback

- Risk (Low×Low): `submission-detail-view.tsx` also renders `GradingResults`, so historical submissions now show paragraph feedback too — desired; self-guards on empty (legacy results without `paragraphFeedback` render nothing).
- Risk (Med×Low): full static render of `GradingResults` may need i18n/other providers → Option B fallback covers this without blocking the phase.
- Risk (Low×Low): layout/visual regression in the 2-col grid. Section already declares `xl:col-span-2`; visually verify once in-app.
- Rollback: remove the import + the single JSX line. Component reverts to unused. No data/backend change.
