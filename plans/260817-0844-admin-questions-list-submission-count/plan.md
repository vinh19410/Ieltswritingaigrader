---
title: "Admin questions list submission count"
description: "Hiện số lượt làm bài (essay đã submit) trên danh sách /admin/questions."
status: pending
priority: P2
effort: 3h
issue: 214
branch: develop
tags: [feature, admin, frontend, backend, api]
blockedBy: []
blocks: []
created: 2026-08-17
---

# Admin questions list submission count

## Overview

Trang `/admin/questions` thêm cột số lượt làm bài. 1 lượt = 1 document `essays` có `questionId` khớp id câu hỏi. Mở đề không ghi Mongo → không đếm. Custom / essay không `questionId` không đếm. Fail AI vẫn +1 vì row `essays` đã insert lúc submit.

## Scope Challenge

- Existing: `AdminWritingQuestionsService.list` chỉ đọc `writing_questions`. Essay insert tại `grading.service.ts` lúc POST grade (`submittedAt` luôn có).
- Requested: hiện count trên list; chỉ tính bài đã submit.
- Complexity: ~7 files, 0 service mới, 2 phases.
- Selected mode: HOLD SCOPE. Planning mode: fast + `--advice` (kongming GO A).

## Locked decisions (kongming GO, 2026-08-17)

| Quyết định | Chọn |
|---|---|
| 1 lượt | `#essays` where `questionId` = hex id câu hỏi |
| Unique users / chỉ bài chấm xong | Không |
| Query | Sau `find` page: `$match questionId $in` (string) + `$group`; thiếu key = 0 |
| Contract | `adminWritingQuestionListItemSchema.extend({ submissionCount })` — không nhét required vào schema mutation |
| Index | `essays { questionId: 1 }` sparse + background |
| UI | Cột `Attempts` sau Type, `tabular-nums`, hiện `0` |
| Sort/filter/public API/denormalize/backfill | Non-goals |

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|---|---|---|
| File overlap (không block) | `260815-0911-admin-generate-review-ai-surfaces-before-publish` cùng sửa `admin-questions-table.tsx` (cột khác) | todo |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Contract, index, list API](./phase-01-start.md) | Pending |
| 2 | [Admin table column](./phase-02-admin-table-column.md) | Pending |

## Success Criteria

- [ ] List page hiện `submissionCount` đúng: 3 POST grade cùng đề (kể cả 1 fail AI) → 3; đề không essay → 0.
- [ ] Essay không `questionId` không tăng count.
- [ ] Create/update/status response không bắt `submissionCount`.
- [ ] Cột Attempts trên `/admin/questions`; invalidate list sau mutation giữ số mới.
- [ ] Tests API + contracts xanh.

## Non-goals

- Không đếm mở đề, rewrite, custom/pre-`questionId`.
- Không require `grading_results`. Không unique user. Không counter denormalize.
- Không sort/filter/search theo count. Không public API. Không backfill essay cũ.

## Open questions

None.

## Docs impact

none — admin list column + admin-only list contract. Changelog lúc ship nếu repo yêu cầu.
