---
title: "Phase 1: Task 1 feedback guidance block"
status: todo
---

# Phase 1: Task 1 feedback guidance block

## Overview

Điền nhánh `isTask1` (hiện = chuỗi rỗng, `grading-prompt-builder.ts:205`) bằng block hướng dẫn feedback Task 1. Áp locked decision #2 (≥2 mốc = trend/change; 1 mốc = comparison) và #3 (map/process không nhận guidance data-chart). Tách block thành constant `TASK_1_FEEDBACK_GUIDANCE` ở đầu file (file >200 dòng).

**Cơ chế gating map/process (FIX I2):** param `type` là free-text ('bar chart'/'line graph'/'map'/'process'…), KHÔNG phải enum → không thể string-gate tin cậy ở code. Vì vậy block được inject cho MỌI Task 1, và việc bỏ qua map/process được xử lý bằng **caveat trong prompt** (dòng đầu block yêu cầu model tự bỏ qua nếu visual là map/process). Behavior = user intent: map/process không nhận guidance data-chart.

## Context

- `apps/api/src/grading/grading-prompt-builder.ts:205` — `${isTask1 ? '' : \`Task 2 idea-depth guidance...\`}`. Task 1 hiện không có guidance.
- Test file: `apps/api/src/grading/grading.service.spec.ts` — pattern có sẵn: gọi `buildGradingPrompt('task1', 'chart', question, essay)` rồi `assert.match(system, /.../)`. Xem test hiện có "should request task1-specific sub-criteria keys" (dòng ~228) và "requests strengthsSummary for both tasks..." (dòng ~346) làm mẫu.

## Requirements

- [x] Nhánh `isTask1` sinh guidance (khác rỗng) khi task = task1.
- [x] Guidance nêu: subject paraphrase; time-point detection với ngưỡng **≥2 = trend/change language**, **đúng 1 = comparison language**; category comparison.
- [x] Guidance được inject cho **mọi Task 1**, dẫn đầu bằng **caveat**: nếu visual là map hoặc process/diagram (không số liệu) thì IGNORE toàn bộ guidance và cho feedback map/process bình thường (FIX I2 — không string-gate `type`).
- [x] Nhánh Task 2 KHÔNG chứa block Task 1 (tránh rò rỉ giữa 2 nhánh).
- [x] Constant `TASK_1_FEEDBACK_GUIDANCE` đặt ở đầu file cùng nhóm các constant hiện có.

## TDD — test trước (lock behavior)

**Anchor rule (FIX I1):** cấm regex generic vacuous. `/trend/i` match sẵn "main trends" trong `TASK_ACHIEVEMENT_DESCRIPTORS`; `/comparison/i`, `/paraphrase/i` cũng rủi ro. PHẢI dùng cụm đặc trưng chỉ có trong block mới. Mọi assert phải FAIL nếu block vắng mặt.

Thêm vào `grading.service.spec.ts`, gọi `buildGradingPrompt('task1', ...)`:

```ts
it('includes Task 1 feedback guidance for data charts with timepoint-based language rules', () => {
  const { system } = buildGradingPrompt(
    'task1',
    'bar chart',
    'The bar chart shows sales of three products in 2015.',
    'The bar chart shows sales of three products in 2015. Product A sold the most.',
  );
  assert.match(system, /Task 1 feedback guidance/);
  assert.match(system, /paraphrase the grammatical subject/);
  // ngưỡng mốc thời gian (locked decision #2) — cụm đặc trưng
  assert.match(system, /TWO OR MORE time points: require TREND\/CHANGE language/);
  assert.match(system, /SINGLE time point .* require category grouping and COMPARISON language/);
  // caveat map/process (FIX I2) — cụm đặc trưng
  assert.match(system, /applies ONLY to charts\/graphs\/tables with numeric data/);
  assert.match(system, /If the Task 1 visual is a map or a process\/diagram/);
});

it('does not leak Task 1 feedback guidance into Task 2 prompts', () => {
  const { system } = buildGradingPrompt(
    'task2',
    'opinion',
    'Some people think technology has made life better. To what extent do you agree?',
    'I agree technology helps.',
  );
  assert.doesNotMatch(system, /Task 1 feedback guidance/);
});
```

Chạy test → FAIL (chuỗi chưa tồn tại). Đây là bước lock. (Lưu ý regex `SINGLE time point .* require...` cần cùng dòng hoặc dùng cờ `s`; trong text block bên dưới hai vế nằm cùng một dòng bullet nên match được.)

## Prompt block text (English, chèn vào code)

Constant ở đầu file:

```ts
const TASK_1_FEEDBACK_GUIDANCE = `Task 1 feedback guidance. SCOPE: this guidance applies ONLY to charts/graphs/tables with numeric data. If the Task 1 visual is a map or a process/diagram (no numeric data), IGNORE all of the following and give normal map/process feedback. Otherwise apply it to weaknesses, suggestions, paragraphFeedback:
- Subject variety: if the essay repeats the same grammatical subject ("the number of...", "the figure...", "the percentage of..."), flag it and tell the student to paraphrase the grammatical subject with 2-3 varied reformulations (nominalisation, "there was a rise in...", inverted structures).
- Detect the chart's time dimension FIRST, then require the matching language:
  - SINGLE time point (exactly one time point, no change over time): require category grouping and COMPARISON language (the highest/lowest, X times as many, compared with, whereas, while). Do NOT expect trend language.
  - TWO OR MORE time points: require TREND/CHANGE language (rose steadily, declined sharply, peaked, fluctuated, remained stable) plus comparison of the magnitude of change across periods.
- Category comparison: when several categories exist, prefer comparison over isolated listing.
- When any of the above is missing, cite it in weaknesses and give a concrete IELTS suggestion; when present, credit it in strengths.
`;
```

Chèn tại dòng 205: đổi `${isTask1 ? '' : \`Task 2 idea-depth...\`}` thành `${isTask1 ? TASK_1_FEEDBACK_GUIDANCE : \`Task 2 idea-depth...\`}`.

Ghi chú: caveat map/process nằm ngay câu đầu ("SCOPE: ... applies ONLY to charts/graphs/tables with numeric data ... If the Task 1 visual is a map or a process/diagram ... IGNORE") — đây là cơ chế gating thật (FIX I2), vì `type` free-text không string-gate được ở code.

## Implementation Steps

1. Viết 2 test trên → chạy → xác nhận FAIL.
2. Thêm constant `TASK_1_FEEDBACK_GUIDANCE` ở đầu file (sau các descriptor/rule constants).
3. Thay chuỗi rỗng ở nhánh `isTask1` (dòng 205) bằng `TASK_1_FEEDBACK_GUIDANCE`.
4. Chạy lại test → PASS.

## Validation

- Narrow: chạy test file grading prompt → 2 test mới xanh, các test cũ (task1 sub-criteria, strengthsSummary) không đỏ.
- Broaden: `pnpm --filter @writebuddy/api test`.

## Risks & rollback

- Risk: regex test phải khớp CHÍNH XÁC cụm trong constant → khi implement, copy nguyên văn cụm anchor ("applies ONLY to charts/graphs/tables with numeric data", "TWO OR MORE time points: require TREND/CHANGE language", "paraphrase the grammatical subject"). Nếu chỉnh wording block phải chỉnh regex đồng thời.
- Risk (FIX I2): map/process không bị string-gate ở code → phụ thuộc model tuân caveat. Chấp nhận được: caveat đứng đầu block, ưu tiên cao; nghiệm thu qualitative ở Phase 4.
- Rollback: revert commit; nhánh isTask1 trở lại rỗng, không ảnh hưởng schema/runtime.

## Success Criteria

- [x] 2 test mới PASS; test cũ không regress.
- [x] Constant `TASK_1_FEEDBACK_GUIDANCE` tồn tại; block inject cho mọi Task 1, dẫn đầu bằng caveat map/process (skip guidance nếu non-data visual); nhánh Task 2 không đổi hành vi.
