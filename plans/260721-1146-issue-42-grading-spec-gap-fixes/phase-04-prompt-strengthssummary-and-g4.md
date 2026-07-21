---
phase: 4
title: "Prompt strengthsSummary + G4 consequence depth"
status: pending
priority: P1
effort: "1.5h"
dependencies: [2]
---

# Phase 4: Prompt strengthsSummary and G4

## Overview

Cập nhật `buildGradingPrompt` để (1) yêu cầu `strengthsSummary` 5–7 câu coaching 4 chiều, (2) Task 2 guidance cause→effect→result/consequence. Không đổi descriptors.

## Requirements

- Functional: JSON schema example + rules include `strengthsSummary: string[5..7]`
- Functional: cover 4 dimensions: thinking (task/ideas) · coherence · vocabulary · grammar
- Functional: coaching tone — khen + hướng nâng band
- Functional: Task 2 only — extra guidance on evaluating result/consequence chains and concrete examples under ideaDevelopment/exampleQuality (no new keys)
- Non-functional: keep prompt size growth minimal (1–2 short paragraphs + schema field)

## Architecture

- Add to required top-level keys list and example JSON skeleton
- Self-check line: strengthsSummary length 5–7
- G4 paragraph only when `!isTask1`

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.service.spec.ts` (prompt content assertions if present)

## Implementation Steps (TDD)

1. Test: Task2 prompt includes `strengthsSummary` and consequence/result guidance keywords.
2. Test: Task1 prompt includes `strengthsSummary` but not Task2-only consequence block (or shared if safe).
3. Implement prompt edits.

## Todo

- [ ] strengthsSummary rules + JSON example
- [ ] G4 Task2 guidance
- [ ] Prompt assertion tests

## Success Criteria

- [ ] Prompt builder tests green
- [ ] No descriptor string changes for bands 4–9

## Risk Assessment

Medium: AI may omit field → grading validation fails more often. Mitigate with clear self-check + optional schema (phase 2) so missing field does not fail; still prefer presence for UX. **Decision:** keep strengthsSummary optional in Zod so missing does not hard-fail grading; prompt still demands it for quality.
