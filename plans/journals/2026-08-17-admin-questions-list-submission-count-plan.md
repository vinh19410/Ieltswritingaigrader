---
title: Admin questions list submission count plan
date: 2026-08-17
summary: "Fast plan + kongming GO A: count essays.questionId on admin list; issue 214"
---

# Admin questions list submission count plan

## What happened

`/ak:plan --github --advice` cho admin questions list hiện số lượt làm bài.

Scout: `essays` insert lúc POST grade với `submittedAt` + optional `questionId` string. Mở đề không ghi Mongo. `list()` admin hiện không đếm.

Kongming GO A: 1 lượt = 1 row `essays` có `questionId` khớp. Không unique user, không require `grading_results`, không denormalize.

## Decision

- HOLD SCOPE, mode fast
- List item `submissionCount`; page-scoped `$match+$group`; sparse index `{questionId:1}`
- Cột UI `Attempts`
- GitHub issue #214 label `ready to review`

## Next steps

User chọn cook / validate / red-team / end.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
