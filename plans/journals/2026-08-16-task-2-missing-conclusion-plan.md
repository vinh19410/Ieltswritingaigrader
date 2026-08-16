---
title: Task 2 missing conclusion plan
date: 2026-08-16
summary: "Parse-on-read plan for Task 2 Conclusion; issue #210; no version bump."
---

# Task 2 missing conclusion plan

## What happened

Owner: Task 2 submit thiếu đoạn Conclusion. Screenshot Hướng dẫn viết = Intro / Body 1 / Body 2.

Generate đã khóa 4 phần. Leak = GET/prewarm serve cache theo version/hash, không re-parse. FE `AIGuide` map as-is.

## Decision

Parse-on-read. Không bump `GUIDE_SCHEMA_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION` (nhường `2026-08-16-v1` cho plan Task 1 overview / #209).

Red-team 2026-08-16:
- Accept: unknown `task` = miss; stringify catch; sample `normalize` only (không kéo word/sentence lên GET); collision thật = `sample-essay.service.ts`.
- Reject: auth public GET; serve parsed bytes; block cook chờ Mongo; hẹp conclusion-only.

Kongming GO. Plan: `plans/260816-2032-task-2-missing-conclusion/`. Issue #210 `ready to review`.

## Next steps

`/ak:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260816-2032-task-2-missing-conclusion/plan.md --advice`

Land PR trước #209. Rebase 2012 giữ `isFreshGuide` + wrap legacy.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
