---
phase: 2
title: "Prompt builder update"
status: completed
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Prompt Builder Update

## Overview

Update `apps/api/src/grading/grading-prompt-builder.ts` to:
1. Remove the hard word-count limits that make feedback shallow
2. Increase the token cap from 4096 → 8000
3. Require every strength/weakness to quote a specific phrase from the essay
4. Add `subCriteria` and `paragraphFeedback` to the JSON output spec

**Previous blocker:** Complete and merge plan `260630-1429-grading-calibration-improvement` before starting this phase. Both plans modify `grading-prompt-builder.ts`.

**Current state:** Completed. Prompt/token-cap code is implemented and live AI smoke verification confirms enriched output appears with all required fields.

<!-- Updated: Validation Session 1 - 260630-1429 must be fully merged before Phase 2 starts -->

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.service.ts` (token cap constant)

## Implementation Steps

1. Read both files in full.

2. In `grading.service.ts`, change the token cap:
```ts
// Before
const GRADING_MAX_COMPLETION_TOKENS = 4096;
// After
const GRADING_MAX_COMPLETION_TOKENS = 8000;
```

3. In `grading-prompt-builder.ts`, remove these constraints from the rules section at the bottom of the system prompt:
   - `Keep each description under 35 words`
   - `Keep every strengths/weaknesses/suggestions item under 20 words`

4. Add the following instruction in the "Be specific" rules area:
   - `For every strength and weakness item, quote a specific phrase or sentence from the essay as evidence, enclosed in double quotes`

5. Add sub-criteria keys to the system prompt. Add a new section `=== SUB-CRITERIA KEYS ===` after the SCORING_CALIBRATION_RULES constant, with task-specific guidance:

**Task 1 (Task Achievement) sub-criteria keys:**
- `relevanceToPrompt`, `keyDataSelection`, `depthOfIdeas`, `appropriatenessOfFormat`, `dataAccuracy`, `wordCount`

**Task 2 (Task Response) sub-criteria keys:**
- `relevanceToPrompt`, `positionClarity`, `ideaDevelopment`, `exampleQuality`, `wordCount`

**Coherence & Cohesion (both tasks):**
- `logicalOrganization`, `introductionAndConclusion`, `cohesiveDevices`, `paragraphing`

**Lexical Resource (both tasks):**
- `vocabularyRange`, `lexicalAccuracy`, `spellingAndWordFormation`

**Grammatical Range & Accuracy (both tasks):**
- `sentenceStructureVariety`, `grammarAccuracy`, `punctuationUsage`

Score each sub-criterion on a 0–10 scale.

6. Update the JSON output format in the system prompt to include `subCriteria` in each criterion block and `paragraphFeedback` as a top-level array:

```json
{
  "overallBand": <number>,
  "taskResponse": {
    "band": <number>,
    "description": "<Vietnamese sentence>",
    "strengths": ["<Vietnamese string with quoted essay phrase>", "<Vietnamese string with quoted essay phrase>"],
    "weaknesses": ["<Vietnamese string with quoted essay phrase>", "<Vietnamese string with quoted essay phrase>"],
    "suggestions": ["<Vietnamese string>", "<Vietnamese string>"],
    "subCriteria": {
      "relevanceToPrompt": <0-10>,
      "keyDataSelection": <0-10>,
      ...
    }
  },
  ...other criteria with same structure...,
  "errors": [...existing format...],
  "paragraphFeedback": [
    {
      "paragraph": "introduction",
      "quote": "<exact substring from the essay>",
      "comment": "<Vietnamese feedback on this paragraph>",
      "rewrite": "<improved English version of the paragraph>"
    }
  ]
}
```

7. Add paragraph feedback instruction to the system prompt:
   - Detect paragraph boundaries (introduction, overview if task1, body1, body2, conclusion)
   - For each paragraph, produce one `paragraphFeedback` entry
   - `quote` must be an exact substring (first 30 words max) from that paragraph
   - `comment` is Vietnamese: what the paragraph does well AND what it lacks
   - `rewrite` is the improved English version at the stated band level

8. Run `pnpm typecheck` and then a manual grading test (inspect the raw AI response to confirm new fields appear).

## Success Criteria

- [x] `GRADING_MAX_COMPLETION_TOKENS` is 8000 in `grading.service.ts`
- [x] Hard word limits removed from prompt rules
- [x] Each strength/weakness instruction explicitly requires an essay quote
- [x] Sub-criteria keys defined for both task types and all 4 criteria
- [x] `paragraphFeedback` is described in the JSON output format
- [x] `pnpm typecheck` passes
- [x] Manual test: AI response includes `subCriteria` on all 4 criteria and ≥2 `paragraphFeedback` entries

## Completion Evidence

- `pnpm --filter @writebuddy/api test:grading` passed, 30 tests.
- `pnpm typecheck` passed.
- `pnpm run check` passed.
- `git diff --check` passed.
- Manual live smoke passed: `apps/api/src/grading-evals/output/grading-eval-20260702T1358-phase2-smoke.jsonl`
  - `parseSuccess=true`, `schemaSuccess=true`, `finishReason=stop`
  - `subCriteria` present on all 4 criteria
  - `paragraphFeedback` entries: 4 (`introduction`, `overview`, `body1`, `body2`)
  - all strengths/weaknesses items include straight double-quoted essay evidence
  - paragraph quote word counts: 15, 12, 16, 17

## Risk Assessment

- **Token cost:** 3-4x increase per grading call. Mitigated by existing `AiUsageLogService` monitoring.
- **File conflict with calibration plan:** Merge calibration plan changes first; apply these on top.
- **AI may not reliably detect paragraph boundaries:** Prompt instructs to use structural cues; `paragraphFeedback` is optional in schema so partial output still passes validation.
