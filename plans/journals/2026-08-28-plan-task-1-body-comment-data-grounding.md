---
title: "Plan: Task 1 body comment data grounding"
date: 2026-08-28
summary: "Lập plan ép comment body1/body2 Task 1 phải neo số liệu thật; prompt-only fix 1 block + tests; issue #251"
---

# Plan: Task 1 body comment data grounding

## What happened
User feedback "Body paragraph thiếu số liệu" từ /submit/6a156b2648e1713b2ca370db (Feedback FAB, screen=submit). Scout xác minh: instruction comment per-paragraph ở grading-prompt-builder.ts:388 là generic, không yêu cầu neo số liệu; paragraphFeedback chỉ tồn tại cho Task 1 (Task 2 bị strip ở grading-response-validation.ts:224-235).

## Decision
- Đặt rule trong paragraphFeedbackGuidance (không phải TASK_1_FEEDBACK_GUIDANCE) tránh 2 bản copy drift.
- Comment body1/body2 phải NÊU TÊN con số thật đoạn report (descriptive, không quote verbatim — field quote 30-word đã đảm nhiệm; mandatory quote sẽ bế tắc đúng ở case body không có số).
- KHÔNG thêm mệnh đề "verify plausible vs given data" — cross-check là việc của TA sweep (c) → errors[]; comment không có backstop validation (z.string() trần).
- Word-cap 60 từ cho comment: chống finish_reason=length reject toàn response (grading-response-validation.ts:191-196) với chỉ 2 attempts (grading-openai-runtime.ts:10).
- Never-invent-numbers áp cho cả comment + rewrite; map/process carve-out trong bullet; overview qualitative 2 chiều (không đòi, không phê số liệu trong overview).
- Mode fast (auto-detect), --github, --advice (kongming same-model counsel vì host GLM, không pin được Fable/Sol).

## Next steps
- /ak:cook plans/260828-2123-task1-body-comment-data-grounding/plan.md sau review.
- Watch: tỷ lệ reject/retry finish_reason=length sau deploy; eval re-baseline coordination với plan 260723-1201 phase-04.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
