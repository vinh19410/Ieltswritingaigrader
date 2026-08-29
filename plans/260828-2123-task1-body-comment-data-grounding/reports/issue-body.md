## Plan ready for review: Task 1 body-paragraph comment data grounding

- **Branch:** `develop`
- **Plan:** [plans/260828-2123-task1-body-comment-data-grounding/plan.md](../blob/develop/plans/260828-2123-task1-body-comment-data-grounding/plan.md)
- **Phase detail:** [phase-01-start.md](../blob/develop/plans/260828-2123-task1-body-comment-data-grounding/phase-01-start.md)
- **Brainstorm report:** None found

## Summary

User feedback "Body paragraph thiếu số liệu" (từ `/submit/<questionId>`, qua Feedback FAB) chỉ ra comment per-paragraph trong kết quả chấm Task 1 không neo vào số liệu của bài viết. Nguyên nhân đã xác minh: instruction dòng 388 trong `buildGradingPrompt` (`paragraphFeedbackGuidance`, Task 1 branch) chỉ yêu cầu generic "Vietnamese feedback on what the paragraph does well and what it lacks".

Plan sửa **một block duy nhất** trong prompt chấm Task 1 để comment `body1`/`body2`:

- **Bắt buộc nêu tên** ít nhất một con số thật đoạn đó report (copy nguyên trạng, ví dụ "54%", "3 million") — reference mô tả, **không** phải quote verbatim (field `quote` 30-word đã đảm nhiệm vai trò đó).
- Khi visual có dữ liệu số nhưng đoạn không report số nào → comment nói rõ thiếu số liệu là nhược điểm chính của đoạn (cùng semantic với TA sweep check (c)).
- **Word-cap ~60 từ** cho comment — chống token overflow (`finish_reason=length` reject toàn bộ response, chỉ 2 attempts: `grading-response-validation.ts:191-196`, `grading-openai-runtime.ts:10`).
- **Carve-out map/process**: comment bàn stages/spatial change, không đòi số liệu.
- **Overview giữ qualitative 2 chiều**: không đòi số liệu và không phê bình việc overview có số (locked decision).
- **Never-invent-numbers áp cho cả entry** (comment + rewrite) — chỉ dùng số có trong essay/question data.

Không đổi: `TASK_1_FEEDBACK_GUIDANCE`, contracts/schema, response validation, rewrite prompt. Task 2 vẫn không có paragraphFeedback.

## Acceptance criteria

- [ ] Prompt Task 1 yêu cầu comment body1/body2 nêu con số thật đoạn đó report (khi visual có dữ liệu số và đoạn có số) và flag "thiếu số liệu" khi visual có số nhưng đoạn không có số
- [ ] Comment có word-cap; never-invent-numbers bao phủ comment + rewrite; map/process không bị đòi số liệu; overview comment không đòi và không phê số liệu
- [ ] Task 2 prompt vẫn KHÔNG chứa paragraphFeedback (test gating giữ nguyên pass)
- [ ] `grading-prompt-builder.test.ts` assert rule mới có ở Task 1 / vắng ở Task 2; toàn bộ test + typecheck pass

## Coordination

Plan liên quan `260723-1201` (issue #69): phase-03 grading-prompt-builder đã completed (không conflict file); phase-04 eval cần biết prompt text đã đổi khi re-baseline.

## Open questions

None.
