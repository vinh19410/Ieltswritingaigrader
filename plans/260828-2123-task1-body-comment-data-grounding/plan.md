---
title: "Task 1 body-paragraph comment data grounding"
description: "Ép comment per-paragraph (body1/body2) của grading Task 1 phải neo vào số liệu thật của bài viết — phản hồi user 'Body paragraph thiếu số liệu' tại /submit/6a156b2648e1713b2ca370db."
status: completed
priority: P1
effort: "2h"
issue: 251
tags: [backend, grading, prompt, task1, feedback-quality]
blockedBy: []
blocks: []
created: 2026-08-28
---

# Task 1 body-paragraph comment data grounding

## Overview

User gửi feedback "Body paragraph thiếu số liệu" từ trang nộp bài (`/submit/6a156b2648e1713b2ca370db`, qua global Feedback FAB → `POST /feedback`). Chẩn đoán đã xác minh: comment per-paragraph trong kết quả chấm Task 1 (`paragraphFeedback.comment` cho `body1`/`body2`) chung chung vì instruction dòng 388 trong `buildGradingPrompt` chỉ yêu cầu "Vietnamese feedback on what the paragraph does well and what it lacks" — không hề yêu cầu comment neo vào số liệu cụ thể của bài viết.

Plan này sửa **một bullet** trong `paragraphFeedbackGuidance` (Task 1 branch) để comment body phải nêu tên các con số thật đoạn đó report và flag rõ "thiếu số liệu" khi body không có số — đúng semantic của TA sweep check (c) — kèm carve-out map/process, giữ doctrine overview-qualitative, và chặn bịa số cho cả comment lẫn rewrite.

## Validated Decisions (kongming counsel, verified against source)

1. **Đặt rule trong `paragraphFeedbackGuidance` (builder:379-391), KHÔNG trong `TASK_1_FEEDBACK_GUIDANCE`.** Rule là field-mechanics của entry PF; PF block đã chứa field-level rules (quote 30-word cap dòng 387). Thêm vào guidance block thứ hai = 2 bản copy phải đồng bộ → drift.
2. **Reference mô tả, KHÔNG quote verbatim trong comment.** Failure mode đích là body KHÔNG có số liệu — mandatory quote bế tắc đúng ở case đó, ép model bịa. Con số ("54%", "3 million") ngắn, language-neutral, copy-safe. Field `quote` (30-word) đã đảm nhiệm vai trò verbatim.
3. **KHÔNG thêm mệnh đề "verify figures plausible vs given data" vào comment.** Mệnh đề kiểu này sẽ mời model khẳng định số liệu sai dựa trên đọc ảnh; đọc sai → comment sai tự tin, không có backstop validation cho `comment` (schema `z.string()` trần). Cross-check số liệu đã có sẵn ở TA sweep (c) (builder:183) → `errors[]`, giữ nguyên.
4. **Word-cap cho comment (≤ 60 từ).** Rủi ro lớn nhất: comment phình → `finish_reason=length` → reject TOÀN BỘ response (`grading-response-validation.ts:191-196`) với chỉ 2 attempts (`grading-openai-runtime.ts:10`). Theo house pattern Task 2 (logicAnalysis "at most 35 words", builder:207-208).
5. **Never-invent-numbers áp cho CẢ entry PF** (comment + rewrite), không chỉ comment — để `rewrite` không tự do thêm số để "lấp chỗ thiếu".
6. **Overview comment giữ qualitative 2 chiều**: không đòi số liệu trong overview VÀ không phê bình việc overview có số (locked decision — builder:174, framework:52, sweep (a):181).
7. **Carve-out map/process viết ngay trong bullet** (prose-gate) — PF block không có SCOPE caveat riêng; code-gate theo `type` không khả thi (free-text, builder:161-165).
8. **Giữ nguyên prefix `"paragraphFeedback": [` trong JSON template** — test `grading-prompt-builder.test.ts:409` assert chuỗi đó.

## Cross-Plan Coordination

- `260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework` (in-progress, issue #69): phase-03 grading-prompt-builder **đã completed** (không conflict file); chỉ phase-04 (eval regression) còn mở. Rule mới là additive → không có output dependency. **Không đặt blockedBy.** Ghi chú: khi phase-04 chạy live eval lại, prompt text đã đổi — coordination được ghi trong Risk Assessment.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Data-grounded body comments in Task 1 PF guidance](./phase-01-start.md) | pending |

## Success Criteria

- [x] Prompt chấm Task 1 yêu cầu comment body1/body2 nêu tên con số thật đoạn đó report (khi đoạn có số) và flag "thiếu số liệu" khi đoạn không có số
- [x] Comment có word-cap; never-invent-numbers bao phủ comment + rewrite; map/process không bị đòi số liệu; overview comment không đòi và không phê số liệu
- [x] Task 2 prompt vẫn KHÔNG chứa paragraphFeedback (test gating giữ nguyên hành vi)
- [x] Unit test `grading-prompt-builder.test.ts` assert rule mới có ở Task 1 / vắng ở Task 2; toàn bộ test + typecheck pass

## Open Questions

None.
