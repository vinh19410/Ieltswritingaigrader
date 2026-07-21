---
title: "Integrate Task 2 Data with Questions UI"
description: "Replace 3 hardcoded Task 2 questions with 445 crawled questions from MongoDB, reusing the same API endpoint and UI patterns already working for Task 1."
status: done
priority: P1
branch: "main"
tags: [frontend, api, mongodb, task2]
blockedBy: []
blocks: []
created: "2026-05-27T07:44:10.259Z"
createdBy: "ck:plan"
source: skill
---

# Integrate Task 2 Data with Questions UI

## Overview

The Task 1 tab already fetches questions from MongoDB via `GET /writing-questions?task=task1`. Task 2 tab still renders 3 hardcoded questions from `TASK_2_QUESTIONS` array. The crawler has already produced 445 Task 2 records in `apps/api/local-export.json`. This plan imports that data and wires the frontend to use the same API path.

## Current State

- **API:** `WritingQuestionsService.findQuestions()` already supports `task=task2` filter — no backend changes needed.
- **Data:** 445 records in `local-export.json` ready for import via existing CLI.
- **Frontend:** `question-selection.tsx:49-51` explicitly skips API call when `task === "task2"` and renders `TASK_2_QUESTIONS` (3 items).
- **Contracts:** `TYPE_LABEL_MAP` only has Task 1 graph types. Task 2 essay types (`agree or disagree`, `discussion`, etc.) have no labels.

## Approach

1. Import crawled data into MongoDB (existing importer CLI)
2. Add Task 2 essay type labels to contracts `TYPE_LABEL_MAP`
3. Remove the `if (task === "task2") return` guard in frontend, enable API fetch + pagination + type filter for Task 2

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Import Task 2 data into MongoDB](./phase-01-import-task-2-data-into-mongodb.md) | Done | 5min |
| 2 | [Update contracts with Task 2 type labels](./phase-02-update-contracts-with-task-2-type-labels.md) | Done | 10min |
| 3 | [Connect frontend Task 2 tab to API](./phase-03-connect-frontend-task-2-tab-to-api.md) | Done | 20min |

## Dependencies

- Requires MongoDB running with `MONGODB_URI` env var set
- Data already crawled in `apps/api/local-export.json`
- Mirrors completed plan: `plans/260526-1650-integrate-questions-ui-with-mongodb`

## Validation Log

### Verification Results
- Claims checked: 6
- Verified: 5 | Failed: 0 | Unverified: 1
- Tier: Light (3 phases)
- Notes: `topic` field stored in MongoDB but not in API projection — deferred by design

### Interview Decisions (Session 1)
1. **Topic field** → Skip for now. Only wire essay type filter. Topic filter deferred to future plan.
2. **EssaySubmission "Đề mẫu" buttons** → Remove. Users arrive via question selection; sample buttons become redundant.
3. **Type filter UX** → Task-specific filters. Show only relevant type buttons per active tab (7 for Task 1, 6 for Task 2).

### Whole-Plan Consistency Sweep
- Phase 1: no changes needed (data import only)
- Phase 2: no changes needed (additive label map)
- Phase 3: updated to reflect removal of "Đề mẫu" buttons from EssaySubmission + task-specific type filter arrays
- Result: **0 unresolved contradictions**
