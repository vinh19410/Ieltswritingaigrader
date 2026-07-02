---
phase: 1
title: "FE: Single essay textarea"
status: completed
priority: P2
dependencies: []
---

# Phase 1: FE: Single essay textarea

## Overview

Replace the 4-section `StructuredEssayForm` in `custom-question-setup.tsx` with a single `Textarea` + total word count display. Mirrors the `FullTestSession` single-textarea pattern.

## Requirements

- Single `Textarea` with `min-h-[300px] resize-y` (same height floor as full-test)
- Word count shown live, colored thresholds matching `StructuredEssayForm`:
  - `< 150` → `text-orange-600`
  - `>= 250` → `text-emerald-600`
- Minimum 50 words to enable submit (unchanged)
- `readOnly` support (when `isGrading`)

## Related Code Files

- Modify: `apps/web/src/app/components/custom-question-setup.tsx`
- Delete (after phase 2 removes all refs): `apps/web/src/app/components/custom-question-essay-source-selector.tsx`
- No change to: `apps/web/src/app/components/essay-submission/structured-essay-form.tsx` (still used elsewhere)

## Store Signature Change (validated decision)

`setRevisionContent(content, sections: EssaySection[])` → make `sections` optional: `setRevisionContent(content, sections?: EssaySection[] | null)`.

Update `apps/web/src/app/app-flow-store.ts`:
- Change `revisionEssaySections: EssaySection[] | null` (already nullable in current type)
- Change `setRevisionContent` signature to `(content: string, sections?: EssaySection[] | null) => void`
- Pass `null` from the single-textarea path; `EssaySubmission.tsx` still passes its sections normally

## Implementation Steps

1. In `custom-question-setup.tsx`:
   - Remove imports: `StructuredEssayForm`, `getDefaultSections`, `EssaySection`
   - Remove state: `sections` (`EssaySection[]`)
   - Add state: `essayText` (`string`, `""`)
   - Replace `getTotalWords(sections)` with inline `countWords(essayText)` (function already exists in file)
   - Replace `buildEssayContent(sections)` → use `essayText.trim()` directly
   - In `handleSubmit`, call `setRevisionContent(content)` (no sections arg)
   - In `handleSubmit`, pass `content: essayText.trim()`
   - Replace `<StructuredEssayForm ... />` with:
     ```tsx
     <Textarea
       value={essayText}
       onChange={(e) => setEssayText(e.target.value)}
       readOnly={isGrading}
       data-readonly={isGrading ? "true" : undefined}
       className="min-h-[300px] resize-y text-sm data-[readonly=true]:cursor-default data-[readonly=true]:bg-muted/30"
       placeholder={t("customQuestion.essayPlaceholder")}
     />
     ```
   - Show total word count with colored threshold below textarea (same pattern as `StructuredEssayForm` footer)
   - Update `canSubmit`: replace `totalWords` guard to use `countWords(essayText) >= 50`

2. Add i18n key `customQuestion.essayPlaceholder` to translation files if missing.

## Success Criteria

- [x] Single textarea renders in place of 4-section form
- [x] Word count updates live and shows correct color thresholds
- [x] Submit disabled when word count < 50
- [x] `readOnly` state disables editing
- [x] `typecheck` passes (`pnpm run typecheck`)
