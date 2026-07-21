---
phase: 1
title: "Update Prompt Builder"
status: completed
priority: P1
dependencies: []
---

# Phase 1: Update Prompt Builder

## Overview

Rewrite the system prompt in `apps/api/src/grading/grading-prompt-builder.ts`
so the AI actually emits `subCriteria` and `paragraphFeedback` (already
accepted by the schema and rendered by the frontend since commit `ebf059f`),
requires an essay quote inside every strength/weakness, and drops the hard
word caps that keep current feedback shallow.

## Requirements

- Functional:
  - Remove the `exactly 2` count restriction on `strengths[]` / `weaknesses[]`
    / `suggestions[]`. Replace with `at least 2` (no upper cap) so the model
    can add more items when the essay clearly warrants it.
    <!-- Updated: Validation Session 1 - user chose "no limit" over keeping
    exactly-2 or widening to 2-3 -->
  - Every `strengths[]` / `weaknesses[]` item for all 4 criteria must embed a
    quoted phrase copied verbatim from the essay content.
  - Each criterion's JSON output includes a `subCriteria` object with
    task-appropriate keys (see Architecture below), scored as **integers
    0-10** (not decimals).
    <!-- Updated: Validation Session 1 - integers chosen over 0.5-step decimals
    to avoid false precision on sub-scores without their own band descriptors -->
  - Output includes a top-level `paragraphFeedback` array: one entry per
    detected essay paragraph that maps to an allowed label, each with
    `paragraph` label, `quote` (verbatim substring from that paragraph),
    `comment` (Vietnamese), `rewrite` (English, improved version of that
    paragraph).
  - Hard word caps removed: `Keep each description under 35 words` and
    `Keep every strengths/weaknesses/suggestions item under 20 words` lines
    deleted from the Rules section.
  - Grammar-error instructions (quote alignment, `Keep quoted essay text
    under 18 words per error example`, `maximum 1 example each`) are
    untouched — they are unrelated to this enrichment and already tested by
    `alignGrammarErrorsToEssay`.
- Non-functional:
  - Keep all criterion commentary in Vietnamese; keep `rewrite` fields and
    IELTS terminology in English, matching existing convention.
  - Do not change the scoring calibration rules or band descriptors — only
    the output-format instructions and Rules section.
  - `GRADING_MAX_COMPLETION_TOKENS` in `grading.service.ts` is already `8000`
    — confirmed via `git log -S`, no change needed.

## Architecture

### Sub-criteria keys (task-dependent)

Add a helper that picks the right key set for `taskResponse`/`taskAchievement`
based on `isTask1`, and fixed key sets for the other three criteria (same for
both tasks):

- **Task 1 (Task Achievement):** `relevanceToPrompt`, `keyDataSelection`,
  `depthOfIdeas`, `appropriatenessOfFormat`, `dataAccuracy`, `wordCount`
- **Task 2 (Task Response):** `relevanceToPrompt`, `positionClarity`,
  `ideaDevelopment`, `exampleQuality`, `wordCount`
- **Coherence & Cohesion (both tasks):** `logicalOrganization`,
  `introductionAndConclusion`, `cohesiveDevices`, `paragraphing`
- **Lexical Resource (both tasks):** `vocabularyRange`, `lexicalAccuracy`,
  `spellingAndWordFormation`
- **Grammatical Range & Accuracy (both tasks):** `sentenceStructureVariety`,
  `grammarAccuracy`, `punctuationUsage`

Each sub-criteria score is an **integer 0–10** (schema
`subCriteriaSchema` in `packages/contracts/src/grading-contracts.ts:43`
accepts any number, but the prompt instructs integers only for readability
on the frontend grid — no band descriptor exists at sub-criterion level to
justify decimal precision).

### Paragraph feedback

`paragraphFeedbackSchema` (`packages/contracts/src/grading-contracts.ts:74-79`)
restricts `paragraph` to `'introduction' | 'overview' | 'body1' | 'body2' |
'conclusion'`. Instruct the model:
- For Task 1: `introduction`, `overview`, `body1`, `body2` (no `conclusion`
  expected, but allowed if present).
- For Task 2: `introduction`, `body1`, `body2`, `conclusion` (no `overview`).
- Generate feedback only for paragraphs it can clearly detect — omit labels
  that don't apply rather than inventing content.
- `quote` must be an exact contiguous substring from that paragraph (same
  verbatim rule already used for grammar error `text` fields).

### Prompt text changes

In the instructions block after `${SCORING_CALIBRATION_RULES}` (currently
lines 97-102 of `grading-prompt-builder.ts`), change the count wording on
`strengths`/`weaknesses`/`suggestions` from `exactly 2` to `at least 2` (no
cap), extend the "For each criterion provide" list to mention `subCriteria`
(integers 0-10), and add a new paragraph describing `paragraphFeedback`. Add
a "quote requirement" sentence for strengths/weaknesses.

In the JSON output template (lines 111-155), add `"subCriteria": {...}` block
inside each of the 4 criteria objects with the task-appropriate keys as
example fields, and add a top-level `"paragraphFeedback": [...]` array with
one example entry showing `paragraph`/`quote`/`comment`/`rewrite`.

In the Rules section (lines 157-166):
- Remove: `- Keep each description under 35 words`
- Remove: `- Keep every strengths/weaknesses/suggestions item under 20 words`
- Add: `- Every strengths/weaknesses item MUST include a short quoted phrase
  copied verbatim from the essay`
- Add: `- For each detected essay paragraph, add one paragraphFeedback entry
  with an exact quoted substring from that paragraph, a Vietnamese comment,
  and an improved English rewrite of that paragraph`
- Keep all other existing rules (overallBand averaging, Vietnamese language,
  error quoting rules, conservative scoring reminder) unchanged.

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Read only (no changes): `packages/contracts/src/grading-contracts.ts`,
  `apps/api/src/grading/grading.service.ts`

## Implementation Steps

1. Add a `SUB_CRITERIA_KEYS` lookup (or inline template strings) for the 4
   criteria, branching Task Response/Achievement keys on `isTask1`.
2. Update the "For each criterion provide" instruction block to add:
   `- subCriteria: object with keys <list> and integer scores 0-10 assessing
   specific sub-dimensions of this criterion`.
3. Add a new instruction block (after the criteria list, before "Also
   identify grammar/vocabulary errors"):
   ```
   Also provide paragraph-level feedback:
   - For each detected essay paragraph (introduction, overview [Task 1 only],
     body1, body2, conclusion [Task 2 only]), add one paragraphFeedback entry
   - quote: exact contiguous substring copied verbatim from that paragraph
   - comment: what's good/wrong about that paragraph (Vietnamese)
   - rewrite: an improved English version of that paragraph at a higher band
   - Omit a paragraph label if you cannot confidently identify that
     paragraph's boundaries in the essay
   ```
4. Update the JSON output template: add `"subCriteria": { "<key>": <number>,
   ... }` inside each of `taskResponse`, `coherenceCohesion`,
   `lexicalResource`, `grammaticalRange` example blocks, using the
   task-appropriate keys from step 1. Add a top-level `"paragraphFeedback":
   [ { "paragraph": "<introduction|overview|body1|body2|conclusion>", "quote":
   "<exact substring from that paragraph>", "comment": "<Vietnamese
   sentence>", "rewrite": "<English rewrite>" } ]` array after `"errors"`.
5. In the Rules list, delete the two hard word-cap lines and add the two new
   rules (quote requirement, paragraphFeedback requirement) from Architecture.
6. Re-read the full file once to confirm the calibration rules and grammar
   error instructions were not touched, and that JSON remains a valid
   template (matching braces).

## Success Criteria

- [x] `buildGradingPrompt(...)` system prompt contains `"subCriteria"` and at
      least one task-appropriate sub-criteria key (e.g. `positionClarity` for
      task2, `keyDataSelection` for task1).
- [x] System prompt contains `"paragraphFeedback"` and instructs
      per-paragraph quote/comment/rewrite.
- [x] System prompt no longer contains `Keep each description under 35
      words` or `Keep every strengths/weaknesses/suggestions item under 20
      words`.
- [x] System prompt still contains the grammar-error quoting rules (`Keep
      quoted essay text under 18 words per error example`, `maximum 1
      example each`) unchanged.
- [x] `pnpm --filter @writebuddy/api build` (or equivalent typecheck)
      succeeds with no new type errors.

## Implementation Log

- Completed 2026-07-01.
- Prompt now uses task-specific `subCriteria` examples for Task 1 vs Task 2.
- Paragraph feedback now explicitly limits labels to schema-supported values
  and tells the model not to invent labels such as `body3`.
- Verification: `pnpm --filter @writebuddy/api build` passed,
  `pnpm --filter @writebuddy/api typecheck` passed, and
  `pnpm --filter @writebuddy/api test:grading` passed.

## Risk Assessment

- **Risk:** Longer prompt increases input tokens per call and may push total
  usage closer to model context limits.
  **Mitigation:** `GRADING_MAX_COMPLETION_TOKENS` is already 8000
  (output-side only); input token growth here is a fixed one-time template
  cost (~300-500 tokens), not proportional to essay length. Acceptable.
- **Risk:** Model may still omit `subCriteria`/`paragraphFeedback` despite
  instructions since both are `.optional()` in the schema.
  **Mitigation:** Out of scope for this phase (prompt engineering iteration
  is expected after real-world observation); schema stays optional so partial
  responses don't fail validation. Flag as a follow-up if observed in
  production logs.
