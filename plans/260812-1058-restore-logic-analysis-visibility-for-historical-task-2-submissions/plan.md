---
title: "Restore logic-analysis visibility for historical Task 2 submissions"
description: "Historical Task 2 submissions (graded before the logicAnalysis feature landed) render nothing where 'Phân tích chuỗi lập luận' should appear. Show a read-only placeholder card in both user and admin submission-detail views instead of an empty section."
status: completed
priority: P1
effort: "3h"
tags: [bugfix, frontend, ui, task2, submissions, admin]
branch: develop
blockedBy: []
blocks: []
created: 2026-08-12
---

# Restore logic-analysis visibility for historical Task 2 submissions

## Overview

User báo: mở lại một submission Task 2 đã chấm ở `/submissions/:id` (user) hoặc `/admin/users/:userId/submissions/:id` (admin) thì phần **"Phân tích chuỗi lập luận"** không hiển thị. Đây là section examiner-depth Task 2-only đã redesign trong PR #175 (v0.0.36).

Code walk end-to-end (frontend `GradingResults.tsx:191` → `grading-logic-analysis-section.tsx:96` → API `submission-query-helpers.ts:115` → persistence `grading.service.ts:216` → validator `grading-response-validation.ts:96` → contract `submission-history-contracts.ts:39`) cho thấy: nếu `grading_results.logicAnalysis` non-empty trong Mongo thì section render bình thường. Không có strip / omit / gate nào ẩn nó ở đường read.

Root cause (kongming counsel, xem `## Advice trail`): **historical Task 2 submissions được chấm trước khi commit `06c62a4d` deploy (khoảng 2026-08-04) không có field `logicAnalysis` trong Mongo doc**. Enforcement `grading-generated-response-enforcement.ts:43-45` (throw nếu thiếu/rỗng cho Task 2) chỉ bắt đầu chặn từ `06c62a4d`; trước đó 100% Task 2 doc không có field. Component hiện tại `return null` khi thiếu data → user thấy trống hoàn toàn (không có tiêu đề, không có ghi chú giải thích).

**Fix (read-only, không backfill):** khi call-site biết chắc `task === 'task2'` và `logicAnalysis` thiếu/rỗng, render một placeholder card giải thích ngắn gọn ("Bài này được chấm trước khi có tính năng Phân tích chuỗi lập luận"). Gate **fail-closed** — chỉ show placeholder khi biết chắc task2 để không nhiễm sang Task 1 hoặc surface có `question.task` undefined.

## Scope Challenge

| Item | Detail |
|------|--------|
| Existing | `GradingLogicAnalysisSection` `return null` khi thiếu data; call-site `GradingResults.tsx:191` render unconditional; cả 2 detail view đã pass `question={{ task: submission.essay.task, ... }}` xuống `GradingResults` |
| Requested | 2 surface: `/submissions/:id`, `/admin/users/:userId/submissions/:id` — read-only, không regrade |
| Complexity | ~4 files, 0 API/DB change, 0 migration, 3 phase ngắn |
| Selected mode | **HOLD SCOPE** (no `--yagni`) · planning depth **fast → default** · `--advice` kongming supervision · `--github` publish |

## Cross-Plan Dependencies

Quét `plans/` tìm plan chưa xong đụng `logicAnalysis` / `GradingResults` / submission-detail:

| Plan | Status | Overlap | Relationship |
|------|--------|---------|--------------|
| `260811-2021-logic-analysis-redesign` | completed (PR #175) | Redesign 3-cột + flawType — cùng component nhưng đã ship | Không block |
| `260811-2024-b-phn-tch-tng-on-vn-cho-task-2` | completed | `GradingResults` gate paragraphFeedback theo `question?.task` — patch cùng file nhưng khác branch logic | Không block |
| `260811-2018-task-2-full-essay-rewrite-reliability-parity-with-task-1` | completed | Rewrite service — không đụng logicAnalysis render path | Không block |

`blockedBy: []` · `blocks: []`

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Historical Task 2 submission ở `/submissions/:id` (user) hiển thị placeholder giải thích thay vì trống | P1 |
| 2 | Historical Task 2 submission ở `/admin/users/:userId/submissions/:id` (admin, read-only) hiển thị placeholder giải thích | P1 |
| 3 | Task 2 submission mới (post-feature) vẫn render 3-cột logic-chain như PR #175 (không regression) | P1 |
| 4 | Task 1 submission KHÔNG hiển thị placeholder (gate fail-closed) | P1 |
| 5 | i18n vi + en cho placeholder copy | P2 |

## Non-goals

- Backfill / regrade historical Task 2 submissions (thay đổi band điểm lịch sử — quyết định product riêng, ngoài scope read-only đã chốt với user)
- Shared submission public view (`/share/:code`) — user không tick trong survey; giữ hành vi cũ
- Full Test embedded panel — grading mới luôn có logicAnalysis (enforcement chặn), không cần placeholder
- API/DB/contract change — mọi thứ ở frontend
- Đổi trigger regrade từ admin — user chốt "chỉ view, không interactive"
- Migration Mongo unset/set logicAnalysis
- Đổi design token / layout của logic-analysis card (Stitch redesign đã ship)

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | [Diagnose — confirm root cause & lock scope](./phase-01-start.md) | Pending | 30m |
| 2 | [Fix historical Task 2 logic-analysis visibility](./phase-02-fix-historical-task-2-logic-analysis-visibility.md) | Pending | 1.5h |
| 3 | [Tests + acceptance verification](./phase-03-tests-acceptance-verification.md) | Pending | 1h |

**Phase 2 gate cứng trên Phase 1.** Nếu Phase 1 tìm thấy Task 2 doc post-feature-deploy thiếu `logicAnalysis`, hypothesis sập → replan (nghi ngờ path ghi đè `$set` trong rewrite service hoặc env mismatch).

## Architecture (target)

```text
[submission-detail-view.tsx  ]                          [admin-submission-detail-view.tsx]
        \                                                   /
         --> GradingResults (question={ task, ... })  <-----
                    |
                    v
         <GradingLogicAnalysisSection
             logicAnalysis={result.logicAnalysis}
             task={question?.task}                    // NEW prop
         />
                    |
                    v
         if (task === 'task2') {
           if (!logicAnalysis || length === 0)
             render <HistoricalPlaceholderCard />     // NEW
           else
             render existing 3-column cards
         } else {
           return null                                // Task 1 / unknown: fail-closed
         }
```

- Không đổi contract, API, persistence, validator.
- Không đổi call-site pattern (chỉ thêm 1 prop `task`).
- Placeholder card dùng cùng token (`Card`, `CardTitle`, muted foreground) như card hiện tại — không cần thêm shadcn/ui component.

## Key files

| Path | Action |
|------|--------|
| `apps/web/src/app/components/grading-logic-analysis-section.tsx` | Add `task` prop; add historical placeholder branch (fail-closed on task2) |
| `apps/web/src/app/components/GradingResults.tsx` | Pass `question?.task` xuống `GradingLogicAnalysisSection` |
| `apps/web/src/i18n/locales/vi/common.json` | Thêm `grading.logicAnalysis.historicalPlaceholder` (title + body) |
| `apps/web/src/i18n/locales/en/common.json` | Thêm `grading.logicAnalysis.historicalPlaceholder` (title + body) |
| `apps/web/test/grading-logic-analysis-section.test.tsx` (new hoặc gộp) | Unit test 4 case: task2+data, task2+empty, task1+empty, undefined+empty |
| `apps/web/test/submission-detail-view.test.tsx` (existing hoặc new) | Compose test: user surface historical Task 2 → placeholder |
| `apps/web/test/admin-submission-detail-view.test.tsx` (existing hoặc new) | Compose test: admin surface historical Task 2 → placeholder |

## Success Criteria

- [ ] Phase 1 diagnosis report kết luận root cause = historical data thiếu `logicAnalysis` (hoặc replan nếu khác)
- [ ] Historical Task 2 submission (user surface) hiển thị placeholder card có tiêu đề "Phân tích chuỗi lập luận" + ghi chú giải thích
- [ ] Historical Task 2 submission (admin surface, `readOnly`) hiển thị cùng placeholder
- [ ] Task 2 submission mới (post-feature): render 3-cột logic-chain không thay đổi
- [ ] Task 1 submission (mọi surface): KHÔNG có placeholder xuất hiện
- [ ] Surface có `question.task` undefined: KHÔNG có placeholder (fail-closed)
- [ ] i18n vi + en cùng shape key
- [ ] Focused unit tests + compose tests pass
- [ ] `pnpm run typecheck` + `pnpm --filter @writebuddy/web test` pass
- [ ] Manual: mở 1 historical Task 2 submission trên dev browser xác nhận

## Risks

| Risk | Mitigation |
|------|------------|
| Placeholder show nhầm trên Task 1 → mất niềm tin | Gate `task === 'task2'` bắt buộc (fail-closed); test Task 1 case rõ ràng |
| Placeholder show nhầm khi `question?.task` undefined (surface Full Test / share cũ) | Fail-closed: undefined không match `'task2'` → không render placeholder; giữ hành vi cũ (return null) |
| Fix chạm cùng file với PR #175 gần đây → merge conflict / regression 3-cột layout | Chỉ thêm branch mới, không sửa render 3-cột; unit test cover task2+data để catch regression |
| User hiểu nhầm placeholder = "bài chấm sai" | Copy rõ ràng: "Bài này được chấm trước khi có tính năng Phân tích chuỗi lập luận. Các bài mới sẽ có phân tích này." — chỉ nói fact về tính năng, không nói về chất lượng |
| Phase 1 tìm thấy Task 2 doc post-feature thiếu data → hypothesis sập | Phase 2 gated cứng trên Phase 1; nếu sập, mở replan điều tra rewrite service `$set` hoặc env mismatch |
| Shared submission surface bị bug tương tự (user không tick nhưng vẫn user-facing) | Ghi non-goal + open question ở cuối; user có thể chọn scope-in ở validate gate nếu muốn |

## Open questions

1. **Shared submission (`/share/:code`)** — user không tick trong survey nhưng cũng là user-facing. Có muốn scope-in cùng plan này (chi phí +30m: pass `task` xuống cùng cách) hay tách plan sau?
2. **Placeholder copy chính xác** — "Bài này được chấm trước khi có tính năng Phân tích chuỗi lập luận" (bản dự phòng). User confirm hoặc đề xuất copy khác trước Phase 2?
3. **Cut-off date hiển thị** — có nên nói "bài chấm trước ngày X sẽ không có" trong placeholder không? (Đề xuất: KHÔNG — hardcode ngày sẽ rot; nói chung chung "bài chấm cũ" đủ.)

## Advice trail

- Mode: `--advice` (kongming)
- Checkpoint 1 (pre-plan): diagnosis strategy → **GO 3-phase** (diagnose → fix → test), fix = placeholder read-only fail-closed, KHÔNG backfill (thay đổi band điểm lịch sử = product decision riêng, ngoài scope)
- Root cause ranking: (a) historical data ~85% · (e) user xem Task 1 ~10% · (b/c/d) 0% (loại bằng bằng chứng code)
- Top 3 rủi ro: fix nhầm surface #3 (shared) · placeholder condition sai nguồn task · đóng bug quá sớm trước probe #1
- Forward `--advice` xuống `/ak:cook` / `/ak:ship` khi implement
- Checkpoint 2 (post-Phase 1 diagnosis): spawn kongming xác nhận hypothesis + go/no-go Phase 2
- Checkpoint 3 (pre-ship): kongming review implementation trước khi tạo PR

## Ship

- Branch: develop (mặc định — features merge vào develop, không main; xem `MEMORY.md`)
- 1 logical ship unit (frontend-only, không API/DB)
- CI: `pnpm --filter @writebuddy/web test` + `pnpm run typecheck`

## Next step after approval

```text
/ak:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260812-1058-restore-logic-analysis-visibility-for-historical-task-2-submissions/plan.md --advice
```

<!-- slug: restore-logic-analysis-visibility-for-historical-task-2-submissions -->
