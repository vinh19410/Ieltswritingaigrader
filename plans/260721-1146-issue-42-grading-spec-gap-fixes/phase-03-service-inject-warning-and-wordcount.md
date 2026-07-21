---
phase: 3
title: "Service inject wordCount + wordCountWarning"
status: pending
priority: P1
effort: "1.5h"
dependencies: [1, 2]
---

# Phase 3: Service inject warning and wordCount

## Overview

Sau Zod validate AI response, gắn deterministic `wordCount` + optional `wordCountWarning`. AI-returned wordCount (nếu có) bị server override.

## Requirements

- Functional: always set `wordCount` from server split-filter count (existing line 47)
- Functional: set `wordCountWarning` via helper when under/over
- Functional: strip any AI-supplied `wordCountWarning` before re-inject (do not trust LLM)
- Functional: persist wordCount on essay (already); optionally store warning on grading_results if cheap — prefer store full result fields that UI needs when loading history later; at minimum return on live response
- Non-functional: no extra OpenAI tokens

## Architecture

```ts
const wordCount = countWords(essay.content)
const wordCountWarning = buildWordCountWarning(essay.task, wordCount)

// after validated.success:
const { wordCount: _aiWc, wordCountWarning: _aiWarn, ...aiData } = validated.data
const gradingResult = {
  ...aiData,
  essay,
  errors: dedupe...,
  submissionId: ...,
  wordCount,
  ...(wordCountWarning ? { wordCountWarning } : {}),
}
```

Prefer omit AI wordCount from spread then set server values.

## Related Code Files

- Modify: `apps/api/src/grading/grading.service.ts`
- Modify: `apps/api/src/grading/grading.service.spec.ts` (schema cases + pure integration if any)
- Modify: persistence insert if we want warning stored (optional — include if insert spreads known fields; currently selective fields — add wordCount + wordCountWarning + strengthsSummary when present for history fidelity)

## Implementation Steps (TDD)

1. Unit-test helper already covers thresholds (phase 1).
2. **RT1:** Before `safeParse`, if `parsed.strengthsSummary` is not an array of 5–7 non-empty strings, delete it so grading still succeeds.
3. **RT1/server trust:** After parse, strip any AI `wordCount` / `wordCountWarning`, re-inject server values.
4. **RT3:** Persist `wordCount`, `wordCountWarning?`, `strengthsSummary?` on `grading_results` insert when present.

## Todo

- [ ] Override wordCount / wordCountWarning after AI parse
- [ ] Persist new fields on grading_results
- [ ] Ensure file-grading path uses same service (no duplicate inject)

## Success Criteria

- [ ] Live grade response always has server wordCount
- [ ] Under/over samples produce warning; mid-range no warning key

## Risk Assessment

Low. Pure post-process. Persistence selective insert must list new fields explicitly.
