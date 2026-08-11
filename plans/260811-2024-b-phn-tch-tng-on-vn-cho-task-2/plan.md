---
title: "Bỏ phân tích từng đoạn văn cho Task 2"
description: "Remove paragraphFeedback / Phân tích từng đoạn văn for Task 2 only; keep Task 1 and Task 2 logicAnalysis + sentenceCorrections."
status: completed
priority: P1
effort: 3h
issue: 171
branch: develop
tags: [feature, backend, frontend, api, grading]
blockedBy: []
blocks: []
created: 2026-08-11
---

# Bỏ phân tích từng đoạn văn cho Task 2

## Overview

Task 2 hiện có 3 lớp feedback reasoning chồng nhau: `paragraphFeedback` ("Phân tích từng đoạn văn"), `logicAnalysis`, và `sentenceCorrections`. Product decision: **bỏ paragraph-by-paragraph analysis chỉ cho Task 2**. Task 1 giữ `paragraphFeedback`. Task 2 giữ `logicAnalysis` + `sentenceCorrections`.

Defense-in-depth (verified by codebase + kongming advice):

1. **Prompt** — Task 2 không request `paragraphFeedback` (cắt token + giảm trùng ý).
2. **API strip** — `task === 'task2'` → delete `paragraphFeedback` trước schema/persist (mirror strip logic blocks của Task 1).
3. **UI gate** — ẩn section khi `question?.task === 'task2'` (cover historical Mongo data).

Không migration Mongo. Schema `paragraphFeedback` vẫn optional.

## Scope Challenge

| Item | Detail |
|------|--------|
| Existing | `grading-prompt-builder.ts` request PF cả 2 task; UI render khi array non-empty; T2 đã enforce logic+sentence |
| Requested | Bỏ PF cho Task 2 only |
| Complexity | ~6 files, 0 new services, 3 short phases |
| Selected mode | **HOLD SCOPE** (no `--yagni`) · planning depth **fast** |

## Cross-Plan Dependencies

| Relationship | Plan | Note |
|-------------|------|------|
| None hard | `260811-2021-logic-analysis-redesign` | Cùng vùng feedback T2 nhưng stub; redesign logic UI **complement** việc bỏ PF, không block |
| None | `260811-2018-task-2-full-essay-rewrite-reliability-parity-with-task-1` | `fullEssayRewrite` path — không đọc PF |

`blockedBy: []` · `blocks: []`

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Task 2 surfaces không hiện "Phân tích từng đoạn văn" (live, history, share, full test) | P1 |
| 2 | Task 1 vẫn hiện paragraph feedback khi model trả | P1 |
| 3 | Task 2 vẫn có `logicAnalysis` + `sentenceCorrections` (enforcement giữ) | P1 |
| 4 | Grade Task 2 mới không persist `paragraphFeedback` | P1 |

## Non-goals

- Xóa field khỏi Zod/contracts
- Bulk `$unset` historical Mongo
- Strip-on-read mapper (phase 2 optional nếu public API cần payload sạch)
- Đụng rewrite / email / PDF
- Hạ `GRADING_MAX_COMPLETION_TOKENS` trong PR này

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | [Scope lock and inventory](./phase-01-start.md) | Pending | 15m |
| 2 | [Remove Task 2 paragraph feedback end-to-end](./phase-02-remove-task-2-paragraph-feedback-end-to-end.md) | Pending | 1.5h |
| 3 | [Tests invert and acceptance](./phase-03-tests-invert-and-acceptance.md) | Pending | 1h |

## Architecture (target)

```text
Task 1 grade:
  prompt asks paragraphFeedback → model may return → persist → UI shows

Task 2 grade:
  prompt bans paragraphFeedback
    → model may still emit (chatty)
    → parseValidatedGradingResponse deletes it
    → persist without PF
    → UI hides section when question.task === 'task2'
    → historical PF in Mongo still hidden by UI gate
```

## Key files

| Path | Action |
|------|--------|
| `apps/api/src/grading/grading-prompt-builder.ts` | Task-gate PF block/template/rules; T2 ban line |
| `apps/api/src/grading/grading-response-validation.ts` | Strip PF for task2 |
| `apps/web/src/app/components/GradingResults.tsx` | UI gate by `question?.task` |
| `apps/api/src/grading/grading-prompt-builder.test.ts` | T1/T2 prompt asserts |
| `apps/api/src/grading/grading.service.spec.ts` | Invert task2 PF prompt expects |
| `apps/api/src/grading/grading-response-validation.test.ts` | Strip unit |
| `apps/web/test/grading-results-paragraph-feedback.test.tsx` | Composition gate |

## Success Criteria

- [ ] Live Task 2 result: no "Phân tích từng đoạn văn"; logic + sentence still show
- [ ] Live Task 1 result: "Phân tích từng đoạn văn" still works when PF present
- [ ] Historical Task 2 submission detail / share: section hidden
- [ ] Full Test Task 2 panel: section hidden
- [ ] New Task 2 grading_results docs: no `paragraphFeedback` field
- [ ] Focused unit tests pass

## Risks

| Risk | Mitigation |
|------|------------|
| Chỉ xóa `TASK_2_PARAGRAPH_FEEDBACK_RULE` nhưng giữ shared template → model vẫn emit + burn tokens | Task-gate **toàn bộ** PF guidance + JSON + rules; explicit T2 ban |
| UI fail-open / fail-closed wrong | Gate `question?.task !== 'task2'` (show unless known T2); never gate by presence of logicAnalysis |
| Tests still assert T2 has PF | Invert in phase 3 |
| Teacher still wants T2 paragraph rewrite cards | Product decision locked; reopen only on explicit user reverse |

## Open questions

None — product intent clear; design confirmed via kongming (`reports/kongming-advice-scope.md`).

## Advice trail

- Mode: `--advice` (kongming)
- Checkpoint: scope/design → GO 3-layer, 1 logical ship unit, no Mongo migration
- Forward `--advice` to `/ak:cook` / `/ak:ship` when implementing

## Next step after approval

```text
/ak:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260811-2024-b-phn-tch-tng-on-vn-cho-task-2/plan.md --advice
```

<!-- slug: b-phn-tch-tng-on-vn-cho-task-2 -->
