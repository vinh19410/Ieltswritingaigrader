---
phase: 1
title: "Import Task 2 data into MongoDB"
status: pending
priority: P2
effort: "5min"
dependencies: []
---

# Phase 1: Import Task 2 data into MongoDB

## Overview

Run the existing writing-question importer CLI against `local-export.json` to insert 445 Task 2 records into the `writing_questions` collection.

## Requirements

- Functional: All 445 records inserted with correct `task: "task2"` field
- Non-functional: Idempotent — re-running should skip duplicates (importer uses content hash)

## Implementation Steps

1. Ensure `MONGODB_URI` and `MONGODB_DB_NAME` are set in `apps/api/.env`
2. Run the importer in apply mode:
   ```bash
   pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input apps/api/local-export.json --apply
   ```
3. Verify insertion count matches expected ~445 records

## Success Criteria

- [ ] `writing_questions` collection contains Task 2 documents with `task: "task2"`
- [ ] Each record has `type`, `title`, `prompt`, `imageUrl`, `sourceUrl`, `tags` fields populated
- [ ] API responds to `GET /writing-questions?task=task2` with imported data

## Risk Assessment

- Low risk: importer is hash-based, won't duplicate existing records
- If `topic` field is present in JSON but not in schema projection, it still persists in MongoDB (pass-through)
