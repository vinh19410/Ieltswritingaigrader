---
phase: 4
title: "Integration Testing"
status: pending
priority: P2
effort: "1h"
dependencies: [2, 3]
---

# Phase 4: Integration Testing

## Overview
Verify the full flow works end-to-end: frontend submit → API → OpenAI → MongoDB → response → UI render. Manual testing + API-level automated test.

## Requirements
- Full flow works with real OpenAI API
- Data persisted correctly in MongoDB
- Frontend renders results without errors

## Related Code Files
- Create: `apps/api/src/grading/grading.service.spec.ts` (unit test with mocked OpenAI)

## Implementation Steps

### 1. API unit test for GradingService
- Mock OpenAI response with valid JSON matching schema
- Verify essay is saved to DB
- Verify grading result is saved to DB
- Verify response matches schema
- Test error case: malformed AI response → proper error thrown

### 2. Manual E2E verification
- Start API (`pnpm dev` in api)
- Start web (`pnpm dev` in web)
- Select a question → write essay → submit
- Verify: loading spinner appears
- Verify: results page shows real AI feedback in Vietnamese
- Verify: MongoDB `essays` collection has new document
- Verify: MongoDB `grading_results` collection has new document

### 3. Build verification
- `pnpm build` passes for all packages
- `pnpm lint` passes (if configured)

## Success Criteria
- [ ] Unit test passes for GradingService
- [ ] Full E2E flow works in browser
- [ ] MongoDB documents created correctly
- [ ] Build passes across all packages
- [ ] No console errors in browser

## Risk Assessment
- OpenAI API key must be set in `.env` for E2E test
- First request may be slow due to cold start
