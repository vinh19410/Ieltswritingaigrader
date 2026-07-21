---
type: brainstorm
date: 2026-07-12
topic: integer-criteria-revision-four-paragraph-rewrite
status: approved-design
modes: [markdown]
---

# Brainstorm: Integer Criteria, Revision Flow, Four-Paragraph Rewrite

## Summary

Approved direction: change new grading criterion bands to integers, restore a deterministic revision action with prefilled context, and guarantee improved essays contain exactly four unlabeled paragraphs.

Use a compatible backend-first approach. Keep legacy grading records unchanged, keep `Nộp bài khác` behavior, and preserve the public `fullEssayRewrite` string while validating structured generation internally.

## Problem Statement

User testing found three product gaps:

- Individual IELTS criteria should not use `.5`; only calculated overall may use `.5`.
- Results need `Viết lại`. Existing questions reopen the submit editor; custom questions reopen the custom tab with previous inputs.
- Improved essay must always have four task-specific paragraphs, but current prompt-only enforcement cannot guarantee this.

## Requirements

| Area | Approved requirement |
| --- | --- |
| Criterion scores | Four original and upgraded criterion bands are integers `4–9`. |
| Overall scores | Backend derives overall from four criteria and rounds to nearest `0.5`. |
| Existing question revision | Open `/submit/:questionId?revise=true` with previous essay sections prefilled. |
| Custom revision | Open `/questions?tab=custom&revise=true`; prefill task, type, prompt, prompt image, and previous essay text. |
| File revision | Prefill extracted text; raw uploaded file is not retained. |
| Submit another | Keep current reset and navigation to `/questions`. |
| Improved Task 1 | Exactly: introduction, overview, body 1, body 2. |
| Improved Task 2 | Exactly: introduction, body 1, body 2, conclusion. |
| Rewrite display | Render four separate paragraphs without visible headings. |

## Scope

### In Scope

- Shared grading and rewrite validation.
- Grading and rewrite prompts.
- Deterministic original and upgraded overall calculation.
- Normal results action area and revision navigation.
- Custom-question form hydration during revision.
- Rewrite generation validation, caching, and paragraph rendering.
- Focused tests, grading eval, and typecheck.

### Out Of Scope

- Full Test revision action.
- Raw uploaded-file persistence.
- Retrospective conversion of legacy `.5` criterion scores.
- Result-page visual redesign beyond the two actions and paragraph rendering.
- New dependencies.

## Codebase Findings

- Shared `bandScoreSchema` currently allows `0.5` for overall and all criteria.
- Grading prompt explicitly instructs half-bands; original overall is currently trusted from AI output.
- Improved overall is already derived by backend, but upgraded criteria still allow half-bands.
- `Nộp bài khác` already calls `resetFlow()` and returns to `/questions`.
- `Viết lại` was previously removed; its locale strings and revision route/state still exist.
- Regular revision support already consumes `revisionEssayContent` and `revisionEssaySections`.
- Custom setup owns local state and does not hydrate from Zustand.
- Rewrite prompt asks for four paragraphs, but response schema accepts any non-empty string and tests accept one-paragraph rewrites.

## Evaluated Approaches

### A. UI-Only Normalization

Round criterion scores and split rewrite text in the browser.

Pros:

- Smallest change.
- Fast visible result.

Cons:

- API, persistence, history, tracking, and UI disagree.
- Does not guarantee semantic paragraph structure.
- Hides invalid model output.

Verdict: reject.

### B. Compatible Backend-First Validation

Use integer generation schemas, derive overall in backend, add opt-in revision route state, and require an internal four-item rewrite paragraph array while preserving the public joined string.

Pros:

- Correct data at source.
- Minimal public API and cache disruption.
- Deterministic navigation and validation.
- Reuses existing store, routes, and components.

Cons:

- Crosses contracts, API, web, eval, and tests.
- Legacy data needs separate read compatibility.

Verdict: approved.

### C. Full Task-Specific Rewrite Contract

Replace `fullEssayRewrite` with named Task 1 and Task 2 section objects across API, persistence, and UI.

Pros:

- Strongest semantic model.
- Easy future section-level interactions.

Cons:

- Larger migration and cache compatibility cost.
- Visible section names are not required.
- Extra abstraction without current product need.

Verdict: reject for now.

## Approved Design

### Integer Criterion Scoring

- Separate criterion-band validation from overall-band validation.
- New original and upgraded criterion output accepts integers `4–9` only.
- Overall accepts `.0` or `.5` and is derived from the four criteria using nearest-half rounding.
- Remove half-band instructions for individual criteria from grading and rewrite prompts.
- Do not trust AI-provided overall arithmetic.
- Keep legacy persisted records readable without rewriting their criterion scores.
- Apply integer rule to new grading and newly generated improved-essay scores.

### Revision Navigation

- Restore a conditional `Viết lại` action on normal single-essay results.
- Do not call `resetFlow()` when revising.
- Existing question: navigate to `/submit/$questionId` with `revise=true`.
- Custom question: navigate to `/questions` with `tab=custom` and `revise=true`.
- Extend question-route search validation for the revision flag.
- Hydrate custom form only when revision flag is active, preventing stale prefill during normal custom-tab visits.
- Prefill selected task, essay type, prompt, prompt image, and revision essay text.
- For file submissions, use server-extracted text already stored in revision state.
- Keep `Nộp bài khác` unchanged: reset flow and navigate to the question list.
- Full Test continues using its existing new-test/retry actions.

### Four-Paragraph Improved Essay

- Use a separate internal generated-response schema requiring exactly four non-empty paragraph strings.
- Prompt orders paragraphs by task:
  - Task 1: introduction, overview, body 1, body 2.
  - Task 2: introduction, body 1, body 2, conclusion.
- Backend joins the validated paragraphs with blank lines into `fullEssayRewrite`.
- Validate collocations against the joined rewrite.
- Return and persist the compatible joined string.
- Reuse cached rewrites only when they split into exactly four non-empty paragraphs; otherwise regenerate.
- Frontend splits the joined string and renders four `<p>` blocks without headings.

## Touchpoints

- `packages/contracts/src/grading-contracts.ts`
- `apps/api/src/grading/grading-prompt-builder.ts`
- `apps/api/src/grading/grading.service.ts`
- `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- `apps/api/src/grading/grading-generated-rewrite-response.ts`
- `apps/api/src/grading/grading-rewrite-score-metadata.ts`
- `apps/api/src/grading/grading-rewrite.service.ts`
- Grading eval contracts, fixtures, metrics, and focused tests.
- `apps/web/src/routes/_app/results.tsx`
- `apps/web/src/routes/_app/questions.tsx`
- `apps/web/src/app/components/GradingResults.tsx`
- `apps/web/src/app/components/grading-results-feedback-sections.tsx`
- `apps/web/src/app/components/custom-question-setup.tsx`
- `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Relevant i18n locale files.

## Risks And Mitigations

| Risk | Mitigation |
| --- | --- |
| Legacy criterion scores contain `.5` | Preserve legacy reads; do not perform lossy rounding or migration. |
| Changed scoring calibration shifts user results | Run grading eval and teacher review before release. |
| Custom form unexpectedly shows stale data | Hydrate only when `revise=true`. |
| Raw file unavailable during revision | Use extracted essay text and clearly avoid promising file restoration. |
| Rewrite model violates structure | Require an internal exact-length paragraph array before persistence. |
| Old cached rewrite has wrong paragraph count | Regenerate when structure is invalid. |

## Acceptance Criteria

- New original criterion scores are integers from `4` through `9`.
- New improved-essay criterion scores are integers from `4` through `9`.
- Original and upgraded overall scores are backend-derived and may end in `.0` or `.5`.
- Existing saved records remain readable and unchanged.
- `Viết lại` from a published question opens its submit route with previous essay sections.
- `Viết lại` from a custom question opens the custom tab with task, type, prompt, image, and previous essay text.
- File-based revision uses extracted text and does not claim to restore the original file.
- `Nộp bài khác` still resets the flow and opens `/questions`.
- Full Test behavior remains unchanged.
- Every new improved essay contains exactly four non-empty paragraphs in task-specific order.
- Improved essay UI renders four paragraphs without headings.
- Focused API tests, web typecheck, grading tests, and grading eval complete successfully.

## Next Steps

Recommended workflow: `/ak:plan --tdd` using this report as input, then implementation, focused testing, grading eval, and code review.

## Dependencies

- Existing TanStack Router search validation and Zustand revision state.
- Existing NestJS/OpenAI rewrite service and MongoDB cached grading results.
- Existing grading eval harness and human/teacher calibration review.

## Unresolved Questions

None.
