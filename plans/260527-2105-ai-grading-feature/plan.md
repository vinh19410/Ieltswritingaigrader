---
title: "AI Grading Feature - Real AI Scoring"
description: "Replace mock client-side grading with real OpenAI-powered IELTS essay scoring, persist essays and results to MongoDB"
status: pending
priority: P1
branch: "main"
tags: [ai, grading, openai, mongodb]
blockedBy: []
blocks: []
created: "2026-05-27T14:13:28.138Z"
createdBy: "ck:plan"
source: skill
---

# AI Grading Feature - Real AI Scoring

## Overview

Replace the mock `generateMockGrading()` client-side function with a real AI grading pipeline:
- Frontend calls `POST /grading` on the API
- API saves essay to MongoDB, calls OpenAI gpt-5.4-mini, parses structured JSON response
- Results saved to MongoDB and returned to frontend
- Frontend renders results using existing `GradingResults` component (no UI changes needed)

## Key Decisions
- **Model**: gpt-5.4-mini (consistent with writing-guide pattern, cost-effective)
- **Persistence**: 2 new collections (`essays`, `grading_results`)
- **Language**: Criteria names English, feedback/suggestions Vietnamese
- **Response format**: OpenAI JSON mode + Zod validation

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Update Contracts](./phase-01-update-contracts.md) | Pending | 1h |
| 2 | [Implement Backend Grading Service](./phase-02-implement-backend-grading-service.md) | Pending | 3h |
| 3 | [Wire Frontend to Real API](./phase-03-wire-frontend-to-real-api.md) | Pending | 1h |
| 4 | [Integration Testing](./phase-04-integration-testing.md) | Pending | 1h |

## Dependencies

- OpenAI API key already configured (used by writing-guide feature)
- MongoDB Atlas already connected
- No cross-plan dependencies
