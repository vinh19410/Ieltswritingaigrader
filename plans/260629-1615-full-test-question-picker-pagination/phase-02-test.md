---
phase: 2
title: "Test"
status: pending
priority: P2
dependencies: [1]
---

# Phase 2: Test

## Overview

Manual verification that pagination works end-to-end in the full test question picker flow. No automated test file is needed given no test framework is set up for these components.

## Implementation Steps

1. Start the dev server: `pnpm dev`
2. Navigate to `/questions`, open the **Full Test** tab
3. Click **"Choose manually"**
4. On the Task 1 picker:
   - Confirm pagination controls appear (prev/next, page indicator)
   - Click **Next** → verify page 2 questions load and differ from page 1
   - Click **Prev** → verify page 1 questions return
   - Select a question on page 2 → verify flow advances to Task 2 picker
5. Repeat steps for Task 2 picker
6. Confirm selected questions appear on the confirm screen
7. Verify no regression on the standalone **Task 1** and **Task 2** tabs (pagination still works there)

## Success Criteria

- [ ] Pagination UI visible in full test picker when questions exceed 12
- [ ] Page navigation updates question list correctly
- [ ] Question selection on any page advances the flow
- [ ] Task 1 / Task 2 standalone tabs unaffected
