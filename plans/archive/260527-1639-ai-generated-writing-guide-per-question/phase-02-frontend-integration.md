---
phase: 2
title: "Frontend Integration"
status: pending
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 2: Frontend Integration

## Overview

Replace the static `WritingGuidePanel` content with a fetch to the new API endpoint. Show loading skeleton on first load, then render AI-generated sections.

## Requirements

- Functional: When a question is selected, fetch its writing guide from API
- Functional: Show loading state while guide is being generated
- Functional: Cache response client-side (React Query) to avoid re-fetching within session
- Non-functional: No layout shift when guide loads

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Modify: `apps/web/src/app/api-client.ts` (add `fetchWritingGuide` function)
- Modify: `packages/contracts/src/index.ts` (export new types)

## Implementation Steps

1. Add `fetchWritingGuide(questionId: string)` to `api-client.ts`:
   ```typescript
   export async function fetchWritingGuide(questionId: string): Promise<WritingGuideResponse> {
     const res = await fetch(`${API_BASE_URL}/writing-questions/${questionId}/writing-guide`)
     if (!res.ok) throw new Error(`API error: ${res.status}`)
     return res.json()
   }
   ```

2. Update `WritingGuidePanel` to:
   - Accept `questionId` prop (or derive from existing `question.id`)
   - Use `useEffect` + `useState` to fetch guide (TanStack Query is NOT installed)
   - Show skeleton/spinner while loading
   - Render AI sections using existing `GuideSection` component
   - Fallback to static guide if fetch fails (graceful degradation)

3. Loading state UI:
   - 4 skeleton blocks matching the guide section layout
   - Subtle pulse animation
   - "Đang tạo hướng dẫn..." text indicator

4. Error state:
   - If API returns error, fall back to current static guide
   - Show small info badge: "Hướng dẫn chung" vs "Hướng dẫn theo đề bài"

## Success Criteria

- [ ] Guide panel fetches AI content when question is selected
- [ ] Loading skeleton shown during generation
- [ ] Cached guide loads instantly on revisit (within same session)
- [ ] Falls back to static guide on API error
- [ ] No layout shift or flicker
