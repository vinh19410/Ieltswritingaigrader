---
phase: 4
title: Handle UI alignment and fallback
status: completed
priority: P2
effort: 1.5h
dependencies:
  - 3
---

# Phase 4: Handle UI alignment and fallback

## Overview

Polish the UI to handle 317 questions gracefully (pagination/infinite scroll), add type filter chips, and ensure the question card design works with image thumbnails.

## Requirements

- 317 questions can't all render at once — need pagination or virtual scroll
- Type filter (bar chart, line graph, etc.) for quick narrowing
- Image thumbnail display without layout shift

## Related Code Files

- Modify: `apps/web/src/app/components/question-selection.tsx`
- Possibly create: `apps/web/src/app/components/question-type-filter.tsx`

## Implementation Steps

1. Add type filter chips above the question grid:
   - "All", "Bar Chart", "Line Graph", "Pie Chart", "Table", "Map", "Process", "Mixed"
   - Filter questions client-side on click
2. Add pagination or "Load more" button:
   - Show 12 questions initially (4 rows × 3 cols)
   - "Show more" loads next 12
3. Update question card layout:
   - If `imageUrl` present: show as small thumbnail (aspect-ratio constrained) above the prompt text
   - If no image: keep current text-only layout
   - Ensure consistent card height with `min-h` and overflow handling
4. Handle long prompts:
   - Truncate prompt text to 3 lines with `line-clamp-3`
   - Full prompt visible on hover tooltip or after selection
5. Graceful degradation:
   - If API fails: fall back to static `WRITING_QUESTIONS` array
   - Show toast/banner indicating "showing cached questions"

## Success Criteria

- [ ] Type filter chips work and update question grid
- [ ] Pagination limits initial render to ~12 cards
- [ ] Image thumbnails display correctly without layout shift
- [ ] Long prompts truncated with ellipsis
- [ ] Fallback to static data if API unavailable
- [ ] No performance issues with 317 questions

## Risk Assessment

- YouPass image CDN (`cms.youpass.vn/assets/...`) may have CORS or hotlink restrictions
- If images blocked: show placeholder icon instead
