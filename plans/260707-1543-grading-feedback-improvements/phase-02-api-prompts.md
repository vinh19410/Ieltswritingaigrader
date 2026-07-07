---
phase: 02
title: Update API prompts
status: pending
---

# Phase 02 — Update API Prompts

Depends on: Phase 01 (contracts must be updated first)

## Files to Modify

- `apps/api/src/grading/grading-prompt-builder.ts`
- `apps/api/src/grading/grading-rewrite-prompt-builder.ts`

---

## 1. grading-prompt-builder.ts

### 1a. Add deduplication + diversity rules

Insert a new `const ERROR_QUALITY_RULES` block after `SCORING_CALIBRATION_RULES` (around line 68):

```ts
const ERROR_QUALITY_RULES = `
ERROR IDENTIFICATION RULES — APPLY STRICTLY:

1. DEDUPLICATION: Each unique text span from the essay may appear in at most ONE error example across ALL categories and criteria combined. If a span is relevant to multiple criteria, assign it to the single most directly affected criterion. Never list the same quoted phrase twice.

2. DIVERSITY PER CRITERION: When identifying errors for each criterion, cover as many distinct sub-element types as possible. Do NOT report 3+ errors of the same sub-type.
   - grammaticalRange: spread across tense errors, subject-verb agreement, clause structure (subordination/coordination), articles/determiners, punctuation — not all comma splices or all tense errors
   - lexicalResource: spread across spelling, word formation, wrong word choice, collocation errors, register/formality mismatch
   - coherenceCohesion: spread across misused transition words, paragraph topic drift, unclear pronoun reference, mechanical/repetitive cohesive devices
   - taskResponse: spread across missing task requirements, unsupported claims, position inconsistency, irrelevant content

3. INSTRUCTOR GUIDANCE: For EVERY error example, you MUST provide:
   - "instructorGuidance": A concise explanation of WHY this is wrong — state the IELTS principle violated (e.g. "Subject-verb agreement: 'people' is plural and requires 'are', not 'is'. Using 'is' here signals weak grammatical control to the examiner.")
   - "ieltsSuggestion": 2–3 concrete IELTS academic alternatives (e.g. "Use: 'people are becoming' / 'the population is growing' / 'individuals are increasingly' — academic register, precise meaning")
`;
```

### 1b. Inject `ERROR_QUALITY_RULES` into the system prompt

In `buildGradingPrompt`, inside the `system` template string, add `${ERROR_QUALITY_RULES}` immediately after `${SCORING_CALIBRATION_RULES}`:

```ts
const system = `You are a strict IELTS Writing examiner...
...
${SCORING_CALIBRATION_RULES}

${ERROR_QUALITY_RULES}

=== SUB-CRITERIA KEYS ===
...`
```

### 1c. Add new fields to the error examples JSON format in the system prompt

Locate the errors JSON block in the system prompt (around line 264–276). Replace the example object inside `examples`:

**Before:**
```json
{
  "text": "<exact contiguous quote copied from the essay>",
  "correction": "<corrected phrase>",
  "explanation": "<Vietnamese sentence>",
  "criterion": "grammaticalRange"
}
```

**After:**
```json
{
  "text": "<exact contiguous quote copied from the essay>",
  "correction": "<corrected phrase>",
  "explanation": "<Vietnamese sentence>",
  "criterion": "grammaticalRange",
  "instructorGuidance": "<English: why it's wrong + IELTS principle violated>",
  "ieltsSuggestion": "<English: 2-3 academic alternatives with brief register note>"
}
```

Also update the self-check rule at line ~294 to include the new fields:
> Before returning JSON, self-check that every error example includes "instructorGuidance" and "ieltsSuggestion" fields — rewrite any missing item before output.

---

## 2. grading-rewrite-prompt-builder.ts

### 2a. Add upgraded bands + word count to the system prompt instructions

In `buildFullEssayRewritePrompt`, inside the `system` string, add after the existing bullet list:

```
- After rewriting, assign an upgraded band score (4.0–9.0, 0.5 increments) for each of the 4 IELTS criteria reflecting the rewritten essay's quality
- Count the exact number of words in the rewritten essay (count every word separated by whitespace)
```

### 2b. Extend the JSON response format in the user prompt

Locate the `user` string's JSON format block. Replace:

```json
{
  "fullEssayRewrite": "<the complete improved essay text — exactly 4 paragraphs separated by blank lines>",
  "topicCollocations": [...]
}
```

With:

```json
{
  "fullEssayRewrite": "<the complete improved essay text — exactly 4 paragraphs separated by blank lines>",
  "topicCollocations": [...],
  "upgradedBands": {
    "taskResponse": <number 4.0–9.0 in 0.5 increments>,
    "coherenceCohesion": <number 4.0–9.0 in 0.5 increments>,
    "lexicalResource": <number 4.0–9.0 in 0.5 increments>,
    "grammaticalRange": <number 4.0–9.0 in 0.5 increments>
  },
  "wordCount": <integer>
}
```

### 2c. Add validation rule for new fields

Append to the "Rules for topicCollocations" section:

```
Rules for upgradedBands:
- Each band must be a realistic upgrade from the original essay's scores — typically 0.5–1.0 higher per criterion
- Do not simply assign Band 7.0 to all criteria — base scores on the actual rewritten quality
- wordCount must be the exact number of space-separated words in fullEssayRewrite
```

---

## Validation

- `pnpm typecheck` must pass
- Manually review that the `ERROR_QUALITY_RULES` constant is correctly referenced in the template string
- Verify the JSON format block in the user prompt of `grading-rewrite-prompt-builder.ts` includes all 4 fields
