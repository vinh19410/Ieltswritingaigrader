---
phase: 3
title: "Tiered scoring deduction"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 3: Tiered scoring deduction

## Overview

Make entry test scoring conservative: apply tiered band deduction after AI grading and adjust the prompt to grade more strictly for short diagnostic essays.

## Requirements

- Functional: Band ≤6.0 → subtract 0.5; Band >6.0 → subtract 1.0; Floor at 4.0; Round to nearest 0.5
- Non-functional: User only sees final adjusted band; raw AI score not exposed

## Architecture

Two-layer approach:
1. **Prompt layer**: Add instruction to `entry-test-prompt-builder.ts` for conservative grading of short essays
2. **Code layer**: Apply tiered deduction in `onboarding.service.ts` after AI response validation

The code deduction is deterministic and testable. The prompt adjustment provides softer calibration.

## Related Code Files

- Modify: `apps/api/src/onboarding/entry-test-prompt-builder.ts` (conservative prompt)
- Modify: `apps/api/src/onboarding/onboarding.service.ts` (deduction logic after validation)

## Implementation Steps

1. Update `entry-test-prompt-builder.ts`:
   - Add to system prompt after "Be fair but realistic":
     ```
     Important: This is a short diagnostic essay (150-250 words). The limited length makes it difficult for writers to fully demonstrate their abilities. Grade conservatively — when in doubt between two band levels, choose the lower one.
     ```

2. Add deduction helper function in `onboarding.service.ts` (private method):
   ```typescript
   private applyEntryTestDeduction(rawBand: number): number {
     const deduction = rawBand > 6.0 ? 1.0 : 0.5;
     const adjusted = rawBand - deduction;
     const floored = Math.max(4.0, adjusted);
     return Math.round(floored * 2) / 2; // round to nearest 0.5
   }
   ```

3. Apply deduction in `gradeEntryTest` method:
   - After `validated.data` is obtained
   - `validated.data.estimatedBand = this.applyEntryTestDeduction(validated.data.estimatedBand);`
   - Return adjusted result (user sees only the deducted band)

4. Run API typecheck: `pnpm --filter @ielts-writing-ai-grader/api exec tsc --noEmit`

## Success Criteria

- [ ] AI prompt includes conservative grading instruction
- [ ] Band 6.0 input → returns 5.5
- [ ] Band 7.0 input → returns 6.0
- [ ] Band 4.0 input → returns 4.0 (floor, not 3.5)
- [ ] Band 4.5 input → returns 4.0
- [ ] Typecheck passes

## Risk Assessment

- Double-penalize risk (prompt + code): prompt makes AI give lower score, then code subtracts more. Mitigation: prompt says "grade conservatively" (soft), not "subtract 0.5" (hard). Real calibration requires testing with sample essays.
- Floor at 4.0 prevents unrealistically low scores that would discourage users.
