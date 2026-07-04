---
type: brainstorm
date: 2026-07-04
topic: inline-errors-criterion-color-navigation
status: approved-design
modes: [markdown]
---

# Brainstorm: Inline Errors Criterion Color Navigation

## Summary

User wants the feedback results page to make every inline error clearly belong to one of the four IELTS scoring criteria. The approved direction is to add a criterion field from the AI/schema, give each criterion its own color, and replace the current inline error panel position with a four-criterion error navigator. Scope includes normal results, saved submission history, and Full Test.

## Problem-First Diagnosis

The visible pain is not only "inline errors need color." The deeper problem: learners see local sentence highlights but cannot connect each issue to the scoring dimension it hurts. That weakens trust and makes the 4 criteria feel separate from the actual essay text.

## Requirements

| Area | Decision |
| --- | --- |
| Expected output | Results UI shows a four-criterion inline error navigator in the current inline error panel position. Each matched inline error carries a criterion badge/color and click-scrolls to an essay highlight with the same criterion color. |
| Acceptance criteria | Every visible inline error belongs to exactly one of `taskResponse`, `coherenceCohesion`, `lexicalResource`, `grammaticalRange`; colors stay consistent in navigator, list item, and essay highlight; Full Test inline errors work too. |
| Scope | Normal `/results`, saved submission detail, Full Test results, contract/prompt/API persistence, focused tests. |
| Out of scope | New grading model selection, broad result page redesign, changing score calculation, changing paragraph feedback or vocabulary enhancement semantics. |
| Constraints | Keep shared Zod contract. Keep quote alignment strict. Do not infer criterion from category on frontend. Keep UI accessible, not color-only. |
| Touchpoints | `packages/contracts/src/grading-contracts.ts`, `apps/api/src/grading/grading-prompt-builder.ts`, `apps/api/src/grading/grading.service.ts`, `apps/api/src/submissions/submissions.service.ts`, `apps/web/src/app/components/GradingResults.tsx`, `apps/web/src/app/components/essay-annotation-view.tsx`, `apps/web/src/app/components/grading-results-inline-errors-section.tsx`, `apps/web/src/app/app-flow-store.ts`, `apps/web/src/app/components/full-test-results.tsx`. |

## Codebase Findings

- Current inline data shape is `errors[].examples[]` with `text`, `correction`, `explanation`; no criterion field exists.
- Current UI builds `EssayAnnotationItem` from `errors[].examples[]` and only preserves `category`.
- Current highlight color is red, with temporary yellow/primary active state after click.
- Previous completed plan filters inline errors to essay-matched items only. Keep that behavior.
- Full Test currently calls `GradingResults` without `essayContent`, so inline error sections are hidden there. Full Test scope requires carrying each task essay content into result rendering.

## Evaluated Approaches

### Approach A: Add criterion to AI schema

Pros:
- Correct source of truth. No frontend guessing.
- Persists through `grading_results`, so saved history works.
- Supports Full Test and future analytics.

Cons:
- Requires contract, prompt, tests, and possibly fixture updates.
- Existing old saved results may lack criterion and need graceful fallback.

Verdict: Recommended and approved.

### Approach B: Frontend heuristic from category

Pros:
- Faster UI-only patch.
- No prompt/schema change.

Cons:
- Wrong for ambiguous categories: cohesion, idea relevance, word choice, sentence control.
- Produces false confidence. Bad for a grading product.

Verdict: Reject.

### Approach C: Color by existing category only

Pros:
- Low risk and backward-compatible.

Cons:
- Does not answer the user goal: 4 IELTS criteria.
- Category count can exceed 4 and clutter the UI.

Verdict: Reject.

## Approved Design

### Data Contract

Add `criterion` to each grammar error example:

```ts
criterion: z.enum([
  "taskResponse",
  "coherenceCohesion",
  "lexicalResource",
  "grammaticalRange",
])
```

Keep it optional only if needed for backward compatibility with old persisted results. New AI responses should be required by prompt and tests.

### Prompt

Update inline error instructions:

- Each error example must include `criterion`.
- `criterion` must be the scoring criterion most directly affected by the error.
- Use `taskResponse` for Task 1 Task Achievement and Task 2 Task Response.
- Do not overuse grammar: vocabulary issues go to `lexicalResource`; linking/ordering issues go to `coherenceCohesion`; missing/developed response issues go to `taskResponse`.

### UI Layout

Replace the current inline error panel position with a criterion navigator:

```text
Results grid
  Question summary        Overall band
  Annotated essay         Four-criterion error navigator
  Criteria tabs           full width
  Paragraph/vocab/rewrite full width
```

Navigator behavior:

- Four compact criterion buttons/cards, each with color, label, count.
- Selecting a criterion filters or expands that criterion's matched inline errors below.
- Each error row shows original text, correction, explanation, category, and criterion badge.
- Clicking error scrolls to annotation and applies same criterion color highlight.
- If a criterion has zero matched errors, show disabled/empty state, not hidden.

### Color System

Use semantic helper map, not scattered Tailwind strings:

| Criterion | Suggested color |
| --- | --- |
| `taskResponse` | blue |
| `coherenceCohesion` | teal |
| `lexicalResource` | amber |
| `grammaticalRange` | rose |

Accessibility rule: color is paired with visible criterion label/badge.

### Full Test

Full Test must pass essay content into `GradingResults` for each task. Since `setFullTestResult` currently strips `essay`, store or derive display-safe `task1EssayContent` and `task2EssayContent` beside each task result, then pass:

```tsx
<GradingResults
  result={task1Result}
  essayContent={task1EssayContent}
  question={task1Question}
/>
```

Do not put raw upload blobs in state. Essay text is already graded content and already returned in the response.

## Risks And Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| AI omits criterion | Invalid response or missing UI color | Zod validation plus prompt regression test. |
| Old saved results lack criterion | History may render no colors | Make UI fallback to neutral "Uncategorized" only for legacy data, or derive defensively with clear label. |
| Full Test stores too much state | Browser storage grows | Store only essay text per task, not files/blobs. |
| Color-only meaning | Accessibility failure | Always show labels and badges. |
| Too many errors in one criterion | Long panel | Keep matched-only filter and criterion tabs/buttons. |

## Success Metrics

- New grading response validates with criterion on every new inline error example.
- Normal result page: clicking an LR error highlights essay text in LR color.
- Saved submission detail: persisted criterion colors replay after refresh.
- Full Test task result: inline errors appear because essay content is available.
- Typecheck passes.
- Focused tests cover criterion grouping and matched-only filtering.

## Recommended Next Plan

Use `/ck:plan --tdd` because the change modifies a shared response contract, prompt output, persistence replay, and Full Test state. Tests should lock behavior before UI polish.

Suggested plan title:

`Inline Errors Criterion Color Navigation`

Suggested phases:

1. Contract and prompt schema.
2. Backend persistence and replay.
3. Web annotation model and criterion navigator UI.
4. Full Test essay-content plumbing.
5. Tests, typecheck, visual verification, docs impact.

## Stakeholder Message

We will not just color existing categories. Each inline error needs a real IELTS criterion from the grading response, so the learner can connect the marked sentence to the score dimension. This costs a small schema/prompt change, but avoids fake precision and makes the feedback more trustworthy.

## Unresolved Questions

None.
