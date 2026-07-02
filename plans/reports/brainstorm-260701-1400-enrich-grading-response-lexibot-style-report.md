# Brainstorm Report: Enrich Grading Response (LexiBot-style)

**Date:** 2026-07-01  
**Session:** 260701-1400  
**Approach chosen:** B — Paragraph-level feedback  
**Priorities:** Paragraph quotes, paragraph rewrite, sub-criteria breakdown, longer/more detailed

---

## Problem Statement

Current grading response is:
- **Too short** — hard word limits (description ≤35 words, each item ≤20 words) make feedback shallow
- **No essay anchoring** — strengths/weaknesses say "you used good vocabulary" without quoting the actual sentence
- **No paragraph breakdown** — feedback is flat across the whole essay; user can't tell which paragraph needs work
- **No sub-criteria** — a single band number for TR hides whether the problem is data accuracy vs. key selection vs. depth
- **No rewrite guidance** — user knows what's wrong but not what "better" looks like

LexiBot reference (3 sample docs at band 5.5, 6.0, 8.5) shows:
1. Per-paragraph analysis: quote → comment → rewrite for each of intro / overview / body1 / body2
2. Sub-criteria scores per main criterion (e.g., TR → Relevance to Prompt 8, Key Data Selection 7, Data Accuracy 9...)
3. Full inline grammar correction with the corrected essay text
4. Token-gated premium features (detailed per-paragraph + sample essay locked behind paywall)

---

## Approaches Evaluated

### A — Relax limits only (rejected)
Remove word caps, increase token budget. Output becomes longer text but same flat structure. No structural value gain. Rejected as insufficient.

### B — Paragraph-level + sub-criteria (chosen)
Extend schema with two new fields:
- `paragraphFeedback[]` — per-paragraph quote/comment/rewrite
- `subCriteria` map inside each criterion score

Increase token cap from 4096 → ~8000. Remove hard word limits; let AI decide depth. Cite essay quotes in all strengths/weaknesses.

### C — Full LexiBot clone (rejected for this sprint)
Add sample essay, inline grammar correction markup, full per-paragraph 4-criteria matrix. Requires complete frontend redesign + premium gating logic. Too large for one sprint.

---

## Agreed Design

### Contract changes (`packages/contracts/src/grading-contracts.ts`)

```ts
// New: sub-criteria per criterion (key-value, task-dependent keys)
export const subCriteriaSchema = z.record(z.string(), z.number().min(0).max(10))

// New: paragraph feedback entry
export const paragraphFeedbackSchema = z.object({
  paragraph: z.enum(['introduction', 'overview', 'body1', 'body2', 'conclusion']),
  quote: z.string(),          // exact substring from essay
  comment: z.string(),        // what's wrong / what's good (Vietnamese)
  rewrite: z.string(),        // improved version of that paragraph (English)
})

// Extended criteriaScoreSchema
export const criteriaScoreSchema = z.object({
  band: z.number()...,
  description: z.string(),
  strengths: z.array(z.string()),    // each MUST contain an essay quote
  weaknesses: z.array(z.string()),   // each MUST contain an essay quote
  suggestions: z.array(z.string()),
  subCriteria: subCriteriaSchema.optional(),
})

// Extended gradingResponseSchema
export const gradingResponseSchema = z.object({
  ...existing fields...,
  paragraphFeedback: z.array(paragraphFeedbackSchema).optional(),
})
```

### Sub-criteria keys (task-dependent, defined in prompt)

**Task 1 (Task Achievement):**
- `relevanceToPrompt`, `keyDataSelection`, `depthOfIdeas`, `appropriatenessOfFormat`, `dataAccuracy`, `wordCount`

**Task 2 (Task Response):**
- `relevanceToPrompt`, `positionClarity`, `ideaDevelopment`, `exampleQuality`, `wordCount`

**Both tasks — CC, LR, GRA:**
- CC: `logicalOrganization`, `introductionAndConclusion`, `cohesiveDevices`, `paragraphing`
- LR: `vocabularyRange`, `lexicalAccuracy`, `spellingAndWordFormation`
- GRA: `sentenceStructureVariety`, `grammarAccuracy`, `punctuationUsage`

### Prompt changes (`grading-prompt-builder.ts`)

1. Remove `GRADING_MAX_COMPLETION_TOKENS` limit from 4096 → increase to 8000
2. Remove hard word limits (35/20 words)
3. Add instruction: every strength/weakness must contain a quoted phrase from the essay
4. Add instruction: generate `paragraphFeedback` for each detected paragraph
5. Add `subCriteria` to JSON output format with task-appropriate keys
6. Keep Vietnamese for all commentary, English for rewrites

### Token budget impact
- Current avg ~1200 completion tokens
- Estimated new avg ~3500-5000 tokens  
- Cost increase: ~3-4x per grading call (acceptable for quality improvement)
- `GRADING_MAX_COMPLETION_TOKENS`: 4096 → 8000

### Frontend (`GradingResults.tsx`)
- Show sub-criteria as a small score grid under each criterion card
- Add `ParagraphFeedbackSection` component:
  - Collapsible per paragraph
  - Shows blockquote of student's original text
  - Comment in Vietnamese
  - Rewrite example (English, styled differently)
- strengths/weaknesses automatically render with in-text quote highlighting

---

## Implementation Phases

1. **Contract** — extend schema, maintain backward compat (all new fields optional)
2. **Prompt** — update `grading-prompt-builder.ts`: token cap, remove limits, add sub-criteria + paragraph feedback instructions + JSON format
3. **API** — no logic changes needed; schema validates new fields automatically
4. **Frontend** — add sub-criteria grid + ParagraphFeedbackSection component; update `GradingResults.tsx`
5. **Test** — update `grading.service.spec.ts` fixtures; add contract tests for new fields

---

## Risks

| Risk | Mitigation |
|------|-----------|
| AI may not detect paragraph boundaries reliably | Prompt instructs to use paragraph number/label from essay structure; fallback: omit paragraphFeedback if unclear |
| Token cost increase | Monitor via existing `AiUsageLogService`; new fields are optional so can be feature-flagged |
| Schema validation failures with richer output | Keep new fields `.optional()` in Zod so partial response still passes |
| Frontend rendering with long rewrites | Collapsible UX, max-height with scroll |

---

## Success Criteria

- Strengths/weaknesses always contain a quoted sentence from the submitted essay
- At least 2 paragraph feedback entries generated per essay (intro + at least one body)
- Sub-criteria scores present for all 4 criteria
- Rewrite examples are in grammatically correct English at the stated band level
- No regression in scoring accuracy (band numbers unchanged by structural addition)
- Token usage stays under 8000 completion tokens per grading call

---

## Unresolved Questions

None — scope is fully defined.
