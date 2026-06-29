---
title: "YouPass Writing Task 2 Crawler"
description: "Crawl IELTS Writing Task 2 questions from youpass.vn public API and output JSON compatible with the existing writing-question importer CLI."
status: pending
priority: P2
branch: "main"
tags: [crawler, youpass, task2]
blockedBy: []
blocks: []
created: "2026-05-27T07:15:22.772Z"
createdBy: "ck:plan"
source: skill
---

# YouPass Writing Task 2 Crawler

## Overview

Crawl IELTS Writing Task 2 questions from youpass.vn public API and output JSON compatible with the existing writing-question importer CLI. Mirrors the Task 1 crawler pattern (`crawl-youpass-task1.ts`).

## Approach

Direct HTTP calls to `api.youpass.vn/v1/quizzes` with `writing_task_type=2` — same unauthenticated public API used for Task 1.

## Key Details

- **API endpoint:** `GET https://api.youpass.vn/v1/quizzes?page_size=20&page={n}&types=7&status=published&is_test=true&quiz_types=3&writing_task_type=2&sort=practice_listing_priority.desc,date_created.desc&submitted_status=2`
- **Total questions:** ~445 across 23 pages
- **Output format:** JSON matching existing importer schema (`{ records: [...] }`)
- **Image URL pattern:** `https://cms.youpass.vn/assets/{thumbnail_uuid}`
- **Source URL pattern:** `https://youpass.vn/luyen-thi/ielts/writing/task-2/{id}`
- **Tag code → essay type mapping:**
  - `AGREE-DISAGREE` → agree or disagree
  - `DISSCUSSION` → discussion
  - `CAUSES-EFFECTS-SOLUTIONS` → causes, problems and solutions
  - `ADVANTAGES-DISADVANTAGES` → advantages and disadvantages
  - `TWO-PART` → two-part question
  - `POSITIVE-NEGATIVE` → positive or negative development
- **Tag code → topic mapping:**
  - `SOCIETY-CULTURE` → society and culture
  - `ENVIRONMENT` → environment
  - `WORK-CAREERS` → work and careers
  - `GOVERNMENT-CRIMINAL-JUSTICE` → government and criminal justice
  - `ECONOMICS` → economics
  - `EDUCATION` → education
  - `HEALTH` → health

## Differences from Task 1

| Aspect | Task 1 | Task 2 |
|--------|--------|--------|
| `writing_task_type` | `1` | `2` |
| Question type tags | Graph types (TABLE, LINE, BAR, PIE, MAP, PROCESS, MIXED) | Essay types (AGREE-DISAGREE, DISSCUSSION, etc.) |
| Topic tags | Not present | Present (SOCIETY-CULTURE, EDUCATION, etc.) |
| Graph fields | Used (`writing_graph_image`, `writing_graph_type`) | All `null` |
| `type` field in output | Graph type (table, line graph, etc.) | Essay type (agree or disagree, discussion, etc.) |
| Additional output field | N/A | `topic` extracted from topic tags |

## Files

- `apps/api/src/writing-question-crawler/crawl-youpass-task2.ts` — main script
- `apps/api/src/commands/crawl-youpass-task2.command.ts` — NestJS CLI command
- `apps/api/package.json` — add `crawl:youpass-task2` script entry

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement crawler script](./phase-01-implement-crawler-script.md) | Pending |
| 2 | [Add CLI command and script entry](./phase-02-add-cli-command-and-script-entry.md) | Pending |
| 3 | [Test dry-run](./phase-03-test-dry-run.md) | Pending |

## Dependencies

- Mirrors pattern from `plans/260526-1533-youpass-writing-task1-crawler` (completed)

## Validation Log

### Verification Results
- Claims checked: 6
- Verified: 5 | Failed: 1 | Unverified: 0
- Tier: Light (3 phases)
- Failures:
  - Plan said `task: 'Task 2'` but importer schema uses `z.enum(['task1', 'task2'])` → corrected to `'task2'`

### Interview Decisions (Session 1)
1. **Task value format** → Use `'task2'` (lowercase, no space) to match importer enum. Propagated to phase-01 and phase-03.
2. **Topic field** → Include `topic` in output. Not in normalized schema but passes through via `rawPayload` to MongoDB.
3. **imageUrl for Task 2** → Include. Same pattern as Task 1 (thumbnail UUID → CMS asset URL).

### Whole-Plan Consistency Sweep
- Checked all 3 phase files + plan.md for stale `'Task 2'` references → all corrected to `'task2'`
- No contradictions found between plan overview and phase implementation steps
- Tag mappings consistent across plan.md and phase-01
- CLI command name (`crawl-youpass-task2`) consistent across phase-02 and package.json script entry
- Result: **0 unresolved contradictions** — plan is eligible for implementation
