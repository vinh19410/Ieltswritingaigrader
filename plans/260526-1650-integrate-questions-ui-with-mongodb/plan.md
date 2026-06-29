---
title: Integrate MongoDB writing_questions with /questions UI
description: >-
  Connect /questions page to crawled YouPass data in MongoDB, add API endpoint,
  update types, handle 317 Task 1 questions with filtering and pagination
status: pending
priority: P1
branch: main
tags:
  - api
  - frontend
  - mongodb
  - integration
blockedBy: []
blocks: []
created: '2026-05-26T09:51:46.195Z'
createdBy: 'ck:plan'
source: skill
---

# Integrate MongoDB writing_questions with /questions UI

## Overview

Replace the 6 hardcoded writing questions with 317 crawled Task 1 questions from MongoDB `writing_questions` collection. Requires: API endpoint, shared contracts, frontend integration, and UI polish (type filters, pagination, image thumbnails).

## Key Data Alignment

| Field | UI (current) | MongoDB (crawled) | Resolution |
|-------|-------------|-------------------|------------|
| id | slug string | `_id` ObjectId | Use `_id.toString()` |
| imageUrl | missing | present | Add to interface + show thumbnail |
| typeLabel | hardcoded | not stored | Derive via `TYPE_LABEL_MAP` |
| taskLabel | hardcoded | not stored | Derive from `task` field |
| type values | "report","process","table" | "bar chart","line graph","map","mixed","pie chart","process","table","unknown" | Use crawled values |
| Task 2 | 3 static questions | not crawled yet | Keep static fallback |

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Add API endpoint for writing questions](./phase-01-add-api-endpoint-for-writing-questions.md) | Pending | Completed |
| 2 | [Update contracts and shared types](./phase-02-update-contracts-and-shared-types.md) | Pending | Completed |
| 3 | [Integrate frontend with API](./phase-03-integrate-frontend-with-api.md) | Pending | Completed |
| 4 | [Handle UI alignment and fallback](./phase-04-handle-ui-alignment-and-fallback.md) | Pending | Completed |

## Dependencies

- Requires `MONGODB_URI` env var available at API runtime
- Depends on data already imported via `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions`
- YouPass CDN images may have hotlink restrictions (fallback needed)

## Cook Command

```bash
/ck:cook plans/260526-1650-integrate-questions-ui-with-mongodb/plan.md
```
