---
phase: 3
title: "Frontend Integration"
status: pending
effort: "1.5h"
dependencies: [2]
---

# Phase 3: Frontend Integration

## Overview

Update `vocabulary-panel.tsx` to call the backend API and display structured results. Add loading state, error handling, and expandable sections for the rich vocabulary data.

## Requirements

- Call POST /vocabulary/lookup on button click or Enter key
- Show loading skeleton while waiting (~2-3s for uncached, instant for cached)
- Display all result fields in organized, readable layout
- Direction tabs switch context (placeholder text + prompt direction)
- Character limit enforcement (50 chars max, already in UI)

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/vocabulary-panel.tsx`
- Create: `apps/web/src/app/components/essay-submission/vocabulary-result-display.tsx`

## Implementation Steps

1. **Update `vocabulary-panel.tsx`**:
   - Import `useMutation` from TanStack Query
   - Create mutation: `POST /vocabulary/lookup` with `authFetch` wrapper
   - Wire "Tra cuu" button to trigger mutation
   - Add Enter key handler on input
   - Show loading state (skeleton) during mutation
   - Show error toast on failure
   - Pass result data to `VocabularyResultDisplay`

2. **Create `vocabulary-result-display.tsx`**:
   - Receives `VocabularyResult` as prop
   - Layout sections:
     - Header: word + IPA + part of speech + band level badge
     - Definition (Vietnamese)
     - Examples (English sentences, numbered)
     - Collocations (comma-separated or chip-style)
     - Writing Tips (IELTS-specific advice)
     - Common Mistakes (warning-styled)
     - Synonyms (chip-style list)
   - Compact design to fit 272px sidebar width
   - Scrollable if content overflows

3. **Loading state**: Simple pulsing skeleton (3-4 lines) matching result layout shape

4. **Error state**: Inline error message with retry button

## Success Criteria

- [ ] Typing word + clicking "Tra cuu" fetches and displays result
- [ ] Enter key triggers lookup
- [ ] Loading skeleton shows during API call
- [ ] Cached results appear instantly
- [ ] Error state shows with retry option
- [ ] All result fields render correctly
- [ ] UI fits within 272px sidebar without horizontal scroll
- [ ] Switching direction tab clears previous result

## Risk Assessment

- **Long AI response time**: mitigated by clear loading state; cached words are instant
- **Sidebar width constraint (272px)**: mitigated by compact design with wrapping text, no fixed-width elements
