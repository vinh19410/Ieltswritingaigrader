---
phase: 1
title: "Implement Rewrite Card UI"
status: pending
priority: P2
effort: "0.5h"
dependencies: []
---

# Phase 1: Implement Rewrite Card UI

## Context Links

- Plan: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260703-2114-results-rewrite-card-always-open/plan.md`
- Target component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Parent result component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Card primitives: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ui/card.tsx`

## Overview

Replace the generated rewrite state from a collapsible card with a normal always-open card. Keep the component boundary and API call unchanged.

## Requirements

- Functional: remove the label `Xem bài viết đã được cải thiện một band`.
- Functional: render `Bài viết cải thiện` as `CardTitle` inside `CardHeader`.
- Functional: when `rewrite` exists, show rewrite text immediately inside `CardContent`.
- Functional: when `rewrite` does not exist, keep generate button, loading label, helper text, and error message.
- Non-functional: no new dependency, no parent prop change, no layout shift outside this section.

## Architecture

Use a single `Card` shape for both states:

```tsx
<Card>
  <CardHeader>
    <CardTitle className="text-lg">Bài viết cải thiện</CardTitle>
  </CardHeader>
  {rewrite ? (
    <CardContent>
      <p className="text-sm leading-relaxed whitespace-pre-line">{rewrite}</p>
    </CardContent>
  ) : (
    <CardContent>
      ...
    </CardContent>
  )}
</Card>
```

Remove the UI-only collapse path:

- `ChevronDown` import
- `Collapsible`, `CollapsibleContent`, `CollapsibleTrigger` imports
- `cn` import if unused after cleanup
- `open` state
- `setOpen(true)` inside `handleGenerate`

## Implementation Steps

1. Open `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`.
2. Remove the `ChevronDown`, `Collapsible*`, and `cn` imports.
3. Remove `const [open, setOpen] = useState(false);`.
4. Remove `setOpen(true);` from `handleGenerate`.
5. Move the `CardTitle` into a `CardHeader` inside `Card`.
6. Replace the `rewrite ? <Collapsible ...>` branch with always-visible `CardContent`.
7. Keep the no-rewrite branch behavior and copy:
   - error message
   - generate button
   - `Đang tạo...`
   - `Tạo bài viết cải thiện`
   - helper text under button
8. Ensure generated and preloaded `fullEssayRewrite` values both render open on first paint.
9. Confirm file remains comfortably under 200 lines; do not split.

## Todo List

- [ ] Remove collapsible imports and local open state.
- [ ] Put `Bài viết cải thiện` inside card header.
- [ ] Render rewrite text directly in card content.
- [ ] Keep generate/loading/error behavior intact.

## Success Criteria

- [ ] No visible `Xem bài viết đã được cải thiện một band` label remains.
- [ ] No collapse chevron or trigger remains in this section.
- [ ] Existing generated rewrite text is visible immediately.
- [ ] Clicking generate still stores and displays the returned rewrite.

## Risk Assessment

- Risk: long rewrite pushes later actions down more than the previous collapsible design. Mitigation: user explicitly requested always-open card; keep typography compact and full-width placement unchanged.
- Risk: removing collapse imports leaves unused code. Mitigation: run web typecheck in Phase 2.

## Security Considerations

- No new data access.
- Do not log essay or rewrite text.
