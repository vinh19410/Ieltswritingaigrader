---
phase: 2
title: "Update i18n keys"
status: completed
priority: P2
dependencies: []
---

# Phase 2: Update i18n keys

## Overview

Add the one new i18n key introduced in Phase 1: `fullTest.session.essayPlaceholder`.
All other strings needed by the redesign already exist in both locale files.

## Related Code Files

- Modify: `apps/web/src/i18n/locales/vi/common.json`
- Modify: `apps/web/src/i18n/locales/en/common.json`

## Implementation Steps

### Vietnamese (`vi/common.json`)

Inside `"fullTest" > "session"`, add:

```json
"essayPlaceholder": "Viết bài của bạn tại đây..."
```

### English (`en/common.json`)

Inside `"fullTest" > "session"`, add:

```json
"essayPlaceholder": "Write your essay here..."
```

## Existing keys reused (no change needed)

| Key | Value (vi) |
|-----|-----------|
| `fullTest.badge` | "60 phút · Task 1 + Task 2" |
| `fullTest.setup.task1Label` | "Task 1" |
| `fullTest.setup.task2Label` | "Task 2" |
| `fullTest.session.submitAll` | "Nộp bài Full Test" |
| `customQuestion.wordCount` | reused for word count display |

## Success Criteria

- [x] `vi/common.json` contains `fullTest.session.essayPlaceholder`
- [x] `en/common.json` contains `fullTest.session.essayPlaceholder`
- [x] No duplicate or missing keys in the session block

## Validation Log

### Session 2 — 2026-07-01
- Added `fullTest.session.essayPlaceholder` in both locale files
- No other i18n keys changed for this redesign
