---
phase: 2
title: Section Grid Layout And Error Navigation
status: completed
priority: P2
effort: 3h
dependencies:
  - 1
---

# Phase 2: Section Grid Layout And Error Navigation

## Context Links

- Plan: `plans/260628-1940-grading-results-section-grid-redesign/plan.md`
- Phase 1: `plans/260628-1940-grading-results-section-grid-redesign/phase-01-data-and-component-boundaries.md`
- Existing UI patterns: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/design-guidelines.md`
- Result component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`

## Overview

Implement the approved section grid. Desktop shows two sections per row for summary/band and essay/errors. Criteria tabs span full width. Inline error list scrolls to and highlights matching annotations in the essay.

## Key Insights

- This is a product workflow UI, not a landing page; keep it dense, readable, and neutral.
- Criteria tabs need full width because 4 labels are long in EN/VI.
- Section grid means page-level scrolling, not fixed split panes.
- Annotation Popover stays owned by the left essay section.

## Requirements

- Functional: normal `/results` renders 5 sections when question summary and essay content exist: question summary, overall band, annotated essay, inline errors, criteria tabs.
- Functional: reusable consumers render only applicable sections when `question` or `essayContent` is absent.
- Functional: right-side error click scrolls to matching left annotation.
- Functional: matching annotation gets temporary highlight after scroll.
- Functional: left annotation click opens existing Popover.
- Non-functional: responsive, keyboard-accessible error buttons, no layout overlap.

## Architecture

```text
GradingResults
  state: activeAnnotationId
  idPrefix = useId()
  annotationModel = createEssayAnnotationModel(essayContent, result.errors, idPrefix)

  grid: xl:grid-cols-2
    QuestionSummarySection       OverallBandSection
    AnnotatedEssaySection        InlineErrorsSection
    CriteriaTabsSection          (xl:col-span-2)
    ActionsSection               (xl:col-span-2)
```

Click flow:

```text
InlineErrorsSection button
  -> document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "center" })
  -> setActiveAnnotationId(item.id)
  -> timeout clear after ~1800ms
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx`
- Optional create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-sections.tsx`
- Modify if new text added: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json`
- Modify if new text added: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json`

## Implementation Steps

1. Replace `GradingResults` top wrapper with section grid:
   ```tsx
   <div className="mx-auto w-full max-w-7xl space-y-4">
     <div className="grid gap-4 xl:grid-cols-2">
       ...
     </div>
   </div>
   ```

2. Build `QuestionSummarySection`:
   - Show title, task/type badge, and prompt preview.
   - Prompt default collapsed with max-height or short preview.
   - Add "Show more / Show less" only if needed; use i18n keys if visible text is new.
   - Hide the section if `question` is absent. Normal `/results` should have `selectedQuestion ?? resultQuestionSummary`; Full Test can omit it in this plan.

3. Convert current score overview card into `OverallBandSection`:
   - Keep `RadialScoreDisplay`.
   - Keep 4 `CriteriaBar`s.
   - Keep `ScoreDeltaCard` above grid or inside top full-width area when `previousResult` exists.
   - Do not remove existing band label logic.

4. Convert annotation card into `AnnotatedEssaySection`:
   - Always show section when `essayContent` exists.
   - If no matched errors, show essay without annotated spans plus a concise empty note.
   - Pass `activeAnnotationId` into `EssayAnnotationView`.
   - Add temporary highlight class on active span:
     ```tsx
     active ? "ring-2 ring-primary ring-offset-2 bg-yellow-100 ..." : ""
     ```
   - Use `cn` from `components/ui/utils.ts` for conditional classes.

5. Build `InlineErrorsSection`:
   - Render one clickable item per error example, grouped or lightly labeled by category.
   - Matched item: button style, click-scroll enabled.
   - Unmatched item: disabled visual state and helper label like "Not found in essay" / "Không tìm thấy trong bài".
   - Show correction and explanation compactly; avoid duplicating the full Popover content.
   - Keep category count visible via existing `Badge` pattern.

6. Implement `scrollToAnnotation(item.id)`:
   - Guard when `item.matched` false.
   - Use `document.getElementById(item.id)`.
   - Use smooth scroll and `block: "center"`.
   - Set active id, clear previous timeout, clear active id after about 1800ms.
   - Store timeout in `useRef<ReturnType<typeof setTimeout> | null>`.
   - Because ids are prefixed, do not build ids manually in the click handler; use `item.id` from the shared model.

7. Move existing 4 criteria tabs into `CriteriaTabsSection`:
   - Keep `Tabs`, `TabsList`, `TabsTrigger`, `ScoreDetail`.
   - Apply `xl:col-span-2`.
   - Keep current responsive trigger classes.

8. Move action buttons into full-width actions row:
   - Keep `Revise Essay` hidden when `onReviseEssay` absent.
   - Keep `Submit Another Essay`.
   - Use icons already present.

9. Remove old "Common Errors" card if the inline error list fully replaces it.
   - Do not keep duplicate error sections.
   - Preserve unmatched examples inside `InlineErrorsSection`.

10. Keep `ScoreDeltaCard` behavior:
   - If revision comparison exists, place it above grid as full-width context.
   - Do not redesign delta card in this plan.

## Todo List

- [ ] Convert root layout to section grid.
- [ ] Add question summary section.
- [ ] Add inline errors section with matched/unmatched state.
- [ ] Wire click-scroll and temporary highlight.
- [ ] Keep annotation click Popover behavior.
- [ ] Keep criteria tabs full width.
- [ ] Remove duplicate common-errors UI.
- [ ] Keep action buttons reachable.

## Success Criteria

- [ ] Desktop `xl+` shows two sections per row for first two rows.
- [ ] Mobile and tablet stack all sections cleanly.
- [ ] Clicking a matched inline error scrolls to the essay annotation.
- [ ] Scrolled annotation receives visible temporary highlight.
- [ ] Clicking annotation opens correction/explanation Popover.
- [ ] Unmatched errors display but do not scroll.
- [ ] Criteria tabs still show all 4 IELTS criteria.
- [ ] No text overlaps, button text fits, no horizontal overflow.

## Risk Assessment

- Risk: duplicate scroll targets when same phrase appears multiple times. Mitigation: model uses left-to-right matching and stable category/example ids.
- Risk: Popover and scroll-click fight for focus. Mitigation: right-side click only highlights; it does not programmatically open Popover.
- Risk: section grid makes essay/errors row uneven. Mitigation: accept natural height; avoid fixed panes because user requested sections, not frames.
- Risk: `SubmissionDetailView` lacks `question` prop. Mitigation: keep question section optional and do not break detail route.

## Security Considerations

- UI-only change.
- Do not inject essay text as HTML.
- No new network calls or permissions.

## Next Steps

- Phase 3 verifies responsive behavior, type safety, and docs updates.
