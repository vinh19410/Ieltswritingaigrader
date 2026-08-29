---
phase: 1
title: "Data-grounded body comments in Task 1 PF guidance"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Data-grounded body comments in Task 1 PF guidance

## Overview

Sửa instruction cho `paragraphFeedback.comment` trong prompt chấm Task 1 (`buildGradingPrompt`) sao cho comment `body1`/`body2` phải neo vào số liệu thật của bài viết: nêu tên con số đoạn đó report, flag "thiếu số liệu" khi body không có số, có word-cap chống token-overflow, carve-out map/process, và never-invent-numbers cho cả comment lẫn rewrite. Cập nhật unit test gating tương ứng.

## Requirements

- Functional: comment body1/body2 (Task 1, visual có dữ liệu số) phải chứa ít nhất một con số thật từ đoạn (ví dụ "54%", "3 million", "1980"); khi visual có dữ liệu số nhưng đoạn không report số nào → comment nói rõ đó là thiếu chính của đoạn (tiếng Việt, ví dụ "đoạn chưa nêu bất kỳ số liệu nào từ biểu đồ").
- Functional: comment tối đa ~60 từ (word-cap tường minh trong prompt).
- Functional: map/process → comment body bàn về stages/spatial change, KHÔNG đòi số liệu.
- Functional: overview comment giữ qualitative — không đòi số liệu và không phê bình việc overview có số.
- Functional: never-invent-numbers áp cho toàn entry PF (comment + rewrite) — chỉ dùng số có trong essay hoặc question data.
- Non-functional: Task 2 prompt không đổi — vẫn KHÔNG chứa paragraphFeedback guidance/JSON/rule (test gating hiện tại phải giữ nguyên pass).
- Non-functional: tăng trưởng prompt ≤ ~8 dòng; giữ nguyên prefix `"paragraphFeedback": [` trong JSON template.

## Architecture

Một điểm sửa duy nhất trong nhánh `isTask1` của `buildGradingPrompt`:

```text
grading-prompt-builder.ts
  buildGradingPrompt (isTask1)
    └─ paragraphFeedbackGuidance (Task 1 only, builder:379-391)
         ├─ bullet "comment" (dòng 388)  ← viết lại thành per-label rule tự chứa
         ├─ (+) data-grounding bullets: name-figures / flag-missing / word-cap
         ├─ (+) map-process carve-out + overview qualitative (2 chiều)
         └─ (+) never-invent áp cho comment + rewrite
    └─ paragraphFeedbackJson (builder:395-405)  ← chỉ đổi placeholder "comment" (tùy chọn), giữ prefix
```

Không đổi: `TASK_1_FEEDBACK_GUIDANCE` (tránh 2 bản copy), schema contracts (`paragraphFeedback` đã đủ: paragraph/quote/comment/rewrite), response validation gating, rewrite prompt.

Draft rule thay bullet dòng 388 (tiếng Anh, khớp ngôn ngữ prompt hiện tại — implementer có thể tinh chỉnh wording, giữ đủ 5 semantic trên):

```text
- comment: Vietnamese feedback on what the paragraph does well and what it lacks, at most 60 words
- body1/body2 comment data grounding (charts/graphs/tables only): the comment MUST name at least one actual figure the paragraph reports (e.g. "54%", "3 million", "1980"), copied as the essay wrote it. If the visual has numeric data but the paragraph reports no figures, state in Vietnamese that the missing data is the paragraph's main lack.
- For map or process visuals, body comments discuss stages or spatial changes and must NOT demand figures.
- The overview comment stays qualitative: never demand figures in the overview and never criticise the overview for containing figures.
- Never invent numbers anywhere in a paragraphFeedback entry (comment or rewrite): only use figures present in the essay or the question data.
```

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts` — `paragraphFeedbackGuidance` Task 1 branch (dòng 379-391); tùy chọn placeholder `"comment"` trong `paragraphFeedbackJson` (dòng 400, giữ prefix dòng 396).
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts` — describe `paragraph feedback task gating` (dòng 402-425).
- Read-only tham chiếu: `apps/api/src/grading/grading-response-validation.ts:191-196` (finish_reason guard — lý do word-cap), `apps/api/src/grading/grading-openai-runtime.ts:10` (MAX_ATTEMPTS=2), `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:17-27` (never-invent doctrine), `apps/api/src/grading/grading-prompt-builder.ts:168-186` (TA sweep (c) semantic).

## Implementation Steps

1. Sửa bullet `comment` (dòng 388) và thêm các bullet data-grounding trong `paragraphFeedbackGuidance` theo Architecture draft ở trên.
2. (Tùy chọn, khuyến nghị) Đổi placeholder JSON dòng 400 thành `"<Vietnamese paragraph feedback grounded in the paragraph's actual figures, max 60 words>"` — giữ nguyên dòng `"paragraphFeedback": [`.
3. Thêm assertion Task 1 vào test hiện có ("asks task 1 for paragraphFeedback guidance..."): assert một substring đặc trưng của rule mới, ví dụ `MUST name at least one actual figure` — substring lấy từ wording cuối cùng sau bước 1 (nếu đã tinh chỉnh wording thì assert theo wording đó), không trùng nơi khác trong system prompt.
4. Thêm assertion Task 2 vào test "omits the paragraphFeedback guidance...": assert `!system.includes(<cùng substring>)`.
5. Chạy verify (xem Success Criteria); sửa regress nếu có.

## Success Criteria

- [x] `node --test` (hoặc `pnpm --filter @writebuddy/api test` scoped) pass cho `grading-prompt-builder.test.ts` — gồm assertion mới Task 1 có / Task 2 không
- [x] Toàn bộ test suite của API workspace pass (không test khác phụ thuộc text prompt cũ)
- [x] `pnpm run typecheck` pass
- [x] Task 2 gating tests (dòng 413-424) giữ nguyên pass không cần sửa assertion cũ

## Risk Assessment

- **Token overflow → reject toàn response** (cao nhất trước khi có cap): comment không cap + yêu cầu grounding → reply dài → `finish_reason=length` → `GradingResponseRejection` sau 2 attempts. Giảm nhẹ: word-cap 60 từ trong rule; theo dõi retry/reject rate sau deploy.
- **Model áp rule nhầm cho map/process**: carve-out viết ngay trong bullet (prose-gate). Tín hiệu rule hỏng: comment map/process đòi số liệu → soften wording, không code-gate theo `type`.
- **Rule mâu thuẫn doctrine overview-qualitative**: đã xử lý 2 chiều (không đòi, không phê). Đối chiếu builder:174 và framework:52 khi sửa.
- **Eval baseline shift** (coordination `260723-1201` phase-04): prompt text đổi → live eval/judge có thể cần re-baseline. Không chặn plan này; người chạy phase-04 cần biết rule mới đã vào prompt.
- **Rollback**: revert 1 commit duy nhất (prompt text + test); không đổi schema/contract nên rollback an toàn tuyệt đối.
