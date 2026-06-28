---
phase: 3
title: "Testing"
status: pending
priority: P2
effort: "1h"
dependencies: [1, 2]
---

# Phase 3: Testing

## Overview

Verify the caching behavior, API error handling, and frontend integration work correctly.

## Implementation Steps

1. **API unit test** (`writing-guide.service.spec.ts`):
   - Mock MongoDB and Gemini client
   - Test: returns cached guide when `writingGuide` field exists
   - Test: calls AI and saves when `writingGuide` field is missing
   - Test: returns 404 for non-existent question ID
   - Test: returns 503 when AI call fails

2. **Manual integration test**:
   - Start dev server
   - Select a question → verify guide generates (loading state visible)
   - Refresh page, select same question → verify instant load (cached)
   - Check MongoDB document has `writingGuide` field populated

3. **Frontend behavior**:
   - Verify skeleton appears during loading
   - Verify fallback to static guide on network error
   - Verify no duplicate AI calls on rapid navigation

## Success Criteria

- [ ] API service tests pass
- [ ] Manual test confirms caching works end-to-end
- [ ] Frontend gracefully handles slow/failed responses
- [ ] No duplicate AI generation for same question
