---
phase: 3
title: "Frontend Replacement"
status: pending
priority: P2
effort: "1.5h"
dependencies: [2]
---

# Phase 3: Frontend Replacement

## Overview

Replace `VocabularyPanel` in `EssaySubmission.tsx` with `CollocationSuggestionsPanel`. The new panel auto-fetches collocations when a question is selected. Clicking a chip copies it to clipboard with a toast. Delete the two vocabulary files that are no longer used.

## Requirements

- Functional:
  - Auto-fetch collocations when `question` prop changes (TanStack Query, enabled only when valid questionId)
  - Display groups as labeled sections with chip badges
  - Click chip → copy to clipboard → toast "Đã copy!"
  - Loading: skeleton (same style as `GuideSkeleton` in `writing-guide-panel.tsx`)
  - No question selected: empty state message
  - API error: show static fallback collocations per task type
- Non-functional: No new dependencies; use `sonner` toast (already in project) and Web Clipboard API

## Architecture

```
EssaySubmission.tsx
  └── CollocationSuggestionsPanel  (right panel, replaces VocabularyPanel)
        props: question: WritingQuestion | null
        → collocationSuggestionsQueryOptions(question?.id)
        → renders groups: [{category, items[]}]
        → each item is a clickable Badge → navigator.clipboard.writeText()
```

## Related Code Files

- Create: `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx`
- Delete: `apps/web/src/app/components/essay-submission/vocabulary-panel.tsx`
- Delete: `apps/web/src/app/components/essay-submission/vocabulary-result-display.tsx`
- Modify: `apps/web/src/app/server-state-query-options.ts` — add `collocationSuggestionsQueryOptions`
- Modify: `apps/web/src/app/api-client.ts` — add `fetchCollocations`, remove `lookupVocabulary`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` — swap import + usage, pass question prop, update header title

## Implementation Steps

1. **`api-client.ts`**: Add `fetchCollocations(questionId, options)` → `GET /writing-questions/:id/collocations`. Remove `lookupVocabulary` function and its import from contracts.

2. **`server-state-query-options.ts`**: Add:
   ```ts
   export function collocationSuggestionsQueryOptions(questionId: string | null | undefined) {
     const enabled = shouldFetchWritingGuide(questionId) // reuse existing helper
     return queryOptions({
       queryKey: ['collocations', questionId] as const,
       queryFn: ({ signal }) => {
         if (!questionId) throw new Error('Question id required')
         return fetchCollocations(questionId, { signal })
       },
       enabled,
       retry: false,
       staleTime: 30 * 60 * 1000,
     })
   }
   ```

3. **`collocation-suggestions-panel.tsx`**: New component:
   - `useQuery(collocationSuggestionsQueryOptions(question?.id))`
   - Loading → skeleton rows
   - Error or no data → static fallback groups per `question.task`
   - No question → empty state "Chọn đề bài để xem gợi ý collocations"
   - Each group: `<p className="text-xs font-medium text-muted-foreground">{category}</p>` + flex-wrap of `<Badge>` chips
   - Click chip: `navigator.clipboard.writeText(item).then(() => toast('Đã copy!'))`

4. **Static fallback collocations** (used when no question or API error):
   - Task 2 groups: "Nêu quan điểm" / "Đưa ra lý do" / "Ví dụ minh họa" / "Nhượng bộ" / "Kết luận"
   - Task 1 groups: "Mô tả xu hướng" / "So sánh" / "Nêu đặc điểm" / "Số liệu" / "Liên kết câu"
   - ~5 phrases per group (hardcoded, not AI)

5. **`EssaySubmission.tsx`**:
   - Replace `import { VocabularyPanel }` → `import { CollocationSuggestionsPanel }`
   - Remove `VocabularyLookupRequest`, `VocabularyLookupResponse` imports if unused
   - Pass `question={displayQuestion as WritingQuestion | null}` to `CollocationSuggestionsPanel`
   - Update right panel header: `{t('vocabulary.title')}` → `"Collocations"` (or add new i18n key)

6. **Delete** `vocabulary-panel.tsx` and `vocabulary-result-display.tsx`

7. Run `pnpm typecheck` and verify no remaining imports of deleted files.

## Success Criteria

- [ ] Right panel shows collocation chips automatically when a question is selected
- [ ] Click chip → clipboard + toast appears
- [ ] Loading skeleton shown while fetching
- [ ] Static fallback shown when no question or API error
- [ ] `vocabulary-panel.tsx` and `vocabulary-result-display.tsx` deleted
- [ ] No TypeScript errors (`pnpm typecheck` passes)
- [ ] No remaining imports of `lookupVocabulary` or deleted files

## Risk Assessment

- **`shouldFetchWritingGuide` reuse**: function is not exported — either export it or inline the logic (`questionId && questionId !== 'custom' && !questionId.startsWith('fallback-')`)
- **`sonner` toast**: verify import path from existing usage in project before writing
- **i18n**: header title change is minimal — use hardcoded string or add new key; don't break existing `t('vocabulary.title')` key if used elsewhere
