---
phase: 3
title: "Test dry-run"
status: pending
priority: P2
effort: "10m"
dependencies: [2]
---

# Phase 3: Test dry-run

## Overview

Run the crawler end-to-end, verify output JSON structure and record count.

## Implementation Steps

1. Run `pnpm --filter @ielts-writing-ai-grader/api crawl:youpass-task2 -- -o task2-export.json`
2. Verify output file exists and contains valid JSON
3. Check `records` array length matches expected ~445
4. Spot-check a few records for correct field mapping:
   - `task` is `'task2'` (matches importer enum)
   - `type` is a valid essay type (not `'unknown'` for most)
   - `topic` is populated for most records
   - `prompt` contains the essay question text
   - `sourceUrl` uses `/task-2/` prefix
5. Clean up test output file

## Success Criteria

- [ ] Crawler runs without errors
- [ ] Output contains ~445 records
- [ ] Records have correct `task` (`'task2'`), `type`, `topic`, `prompt`, `sourceUrl` fields
- [ ] No `'unknown'` type for >90% of records
