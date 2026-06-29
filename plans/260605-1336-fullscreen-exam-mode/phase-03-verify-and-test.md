---
phase: 3
title: "Verify and test"
status: completed
priority: P1
effort: "10m"
dependencies: [1, 2]
---

# Phase 3: Verify and test

## Overview

Build, run dev server, and manually verify the fullscreen exam flow works end-to-end.

## Implementation Steps

1. Build check:
   ```
   cd apps/web && pnpm build
   ```

2. Start dev server and verify:
   - Navigate to `/questions`
   - Click a question → should go to submit page in fullscreen layout (no sidebar)
   - Header shows Back button + WriteBuddy badge
   - Only essay form visible (no quota banner, no recent attempts)
   - Click Back → returns to `/questions`
   - Test custom question flow (`/submit/custom`)

3. Edge cases:
   - Unauthenticated user accessing `/submit/:id` → should redirect to sign-in
   - User with 0 remaining quota → should see QuotaBlockedView

## Success Criteria

- [ ] Build passes
- [ ] Submit page renders in fullscreen layout (no sidebar)
- [ ] Navigation from questions to submit works
- [ ] Back button returns to /questions
- [ ] Auth redirect works for unauthenticated users
- [ ] QuotaBlockedView still shown when quota exhausted
