---
phase: 3
title: "Results UI Auto Load"
status: completed
priority: P2
dependencies: [1, 2]
---

# Phase 3: Results UI Auto Load

## Context Links

- Plan: [Auto Lazy Improved Essay Collocations](./plan.md)
- Shared result surface: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Current rewrite section: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Web API client: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts`

## Overview

Replace the manual rewrite button with an auto-lazy improved essay section. The result grid should show scores and inline errors first, then show section-local loading, cached content, highlighted collocation phrases, and the compact collocation list.

## Requirements

- Functional: auto-start lazy rewrite query when `submissionId` exists.
- Functional: support normal results, saved submission detail, Full Test Task 1, and Full Test Task 2 through shared `GradingResults`.
- Functional: highlight matched collocation phrases in `fullEssayRewrite` without `dangerouslySetInnerHTML`.
- Functional: render all 10 collocations in a compact list/table with `phrase`, `phonetic`, `meaningVi`.
- Functional: remove result-side `Từ vựng đáng học`.
- Functional: hide result-side `Phân tích từng đoạn văn`.
- Non-functional: main grading result must not suspend or block on the lazy query.
- Non-functional: duplicate `GradingResults` instances in Full Test must dedupe by `submissionId`.

## Architecture

Use TanStack Query in the improved essay section:

```ts
useQuery({
  queryKey: ["grading-rewrite", submissionId],
  queryFn: () => generateFullEssayRewrite(submissionId),
  enabled: Boolean(submissionId),
  retry: false,
  staleTime: Infinity,
})
```

The section renders:

1. Initial card skeleton/loading text when query is pending.
2. Improved essay with phrase highlights when query succeeds.
3. Compact collocation list below the essay.
4. Error message and retry button only inside the improved essay section.
5. Nothing when `submissionId` is absent.

Highlighting helper should segment text safely:

```ts
type RewriteSegment =
  | { kind: "text"; text: string }
  | { kind: "highlight"; text: string; phrase: string }
```

Sort phrase matches by start position, prefer longer phrases when overlap, and match case-insensitively while preserving original essay casing in rendered text.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/server-state-query-options.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Modify or replace: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-collocation-highlight-segments.ts`
- Optional delete if unused: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-vocabulary-enhancements-section.tsx`
- Keep but stop rendering: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-paragraph-feedback-section.tsx`
- Add tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/grading-collocation-highlight-segments.test.ts`

## Implementation Steps

1. Update `generateFullEssayRewrite()` type handling to return the new `GradingRewriteResponse`.
2. Add `gradingRewriteQueryOptions(submissionId)` in `server-state-query-options.ts`, or keep the query local if it avoids churn.
3. Refactor `GradingFullEssayRewriteSection` into an auto query section; remove manual default generate button.
4. Pass initial cached `fullEssayRewrite` and `improvedEssayCollocations` from `result` when present so saved details can render immediately.
5. Create and test `createCollocationHighlightSegments(fullEssayRewrite, collocations)`.
6. Render highlights as React text spans with accessible color/weight; keep list text visible so color is not the only signal.
7. Remove `GradingVocabularyEnhancementsSection` render from `GradingResults`.
8. Remove `GradingParagraphFeedbackSection` render from `GradingResults`; leave data and component available for future screens.
9. Verify Full Test two-column desktop layout does not duplicate network calls for the same submission id and does not overflow with the new full-width section.
10. Keep copy concise and Vietnamese-aligned: `Bài viết cải thiện`, `Đang tạo bài viết cải thiện...`, `Collocations nên học`.

## Success Criteria

- [ ] Scores, criteria, inline errors, and navigation render without waiting for rewrite query.
- [ ] Improved essay auto-loads for any result with `submissionId`.
- [ ] The default UI has no manual generate button.
- [ ] Query cache dedupes duplicate renders by `submissionId`.
- [ ] Collocation phrase matches are highlighted safely without raw HTML.
- [ ] Unmatched collocations still show in the list.
- [ ] `Từ vựng đáng học` is absent from result UI.
- [ ] `Phân tích từng đoạn văn` is absent from result UI.
- [ ] Web typecheck passes.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Auto-query side effect surprises users with background AI work. | Medium | Scope to result pages only after grading has persisted `submissionId`; keep loading local to section. |
| Full Test renders two result panels and starts two queries. | Low | Expected: one query per task/submission; query keys dedupe identical ids. |
| Highlighting breaks punctuation or casing. | Low | Preserve original rewrite substrings; match case-insensitively only for locating segments. |
| Result grid becomes crowded. | Medium | Keep improved essay full-width and compact collocation list; remove old vocabulary and paragraph sections. |
