---
title: "Phase 2: Task 2 concrete example rule"
status: todo
---

# Phase 2: Task 2 concrete example rule

## Overview

Thêm rule vào block Task 2 idea-depth (`grading-prompt-builder.ts:205–209`): khi feedback khuyên học viên "thêm/cải thiện ví dụ", cấm gợi ý chung chung; phải model minh hoạ cụ thể (country/region + group of people + action/outcome); cấm bịa số liệu. Tách constant `TASK_2_EXAMPLE_RULE`.

**Dependency:** blockedBy Phase 1 (cùng sửa `grading-prompt-builder.ts`). Làm tuần tự sau Phase 1.

## Context

- Block Task 2 idea-depth nằm ở nhánh else của `${isTask1 ? ... : \`Task 2 idea-depth guidance...\`}` (dòng 205–209). Rule mới nối vào cuối block này (áp cho `suggestions[].fix/.explanation` và `paragraphFeedback.rewrite`).
- Test file: `apps/api/src/grading/grading.service.spec.ts`. Xem test "requests strengthsSummary ... consequence depth only for Task 2" (dòng ~346) làm mẫu Task 2 assertion.

## Requirements

- [x] Nhánh Task 2 chứa rule: cấm advice chung chung ("add a specific example"), yêu cầu nêu **country/region cụ thể + group of people + concrete action/outcome**.
- [x] Cấm bịa số liệu (no fabricated statistics).
- [x] Nhánh Task 1 KHÔNG chứa rule này.
- [x] Constant `TASK_2_EXAMPLE_RULE` ở đầu file.

## TDD — test trước (lock behavior)

**Anchor rule (FIX I1):** dùng cụm đặc trưng chỉ có trong rule mới, không dùng regex 1-từ generic. Mọi assert phải FAIL nếu rule vắng.

```ts
it('requires concrete illustrations (country/group/outcome) when advising Task 2 examples', () => {
  const { system } = buildGradingPrompt(
    'task2',
    'opinion',
    'Some people think technology has made life better. To what extent do you agree?',
    'I agree technology helps.',
  );
  assert.match(system, /DO NOT give generic advice \("add a specific example"\)/);
  assert.match(system, /name a specific country\/region, a specific group of people, and a concrete action or outcome/);
  assert.match(system, /Do not fabricate statistics/);
});

it('does not add the Task 2 concrete-example rule to Task 1 prompts', () => {
  const { system } = buildGradingPrompt(
    'task1',
    'bar chart',
    'The bar chart shows sales in 2015.',
    'Product A sold the most.',
  );
  assert.doesNotMatch(system, /DO NOT give generic advice/);
});
```

Chạy → FAIL. Lock.

## Prompt block text (English)

Constant:

```ts
const TASK_2_EXAMPLE_RULE = `- When advising the student to add or improve an example, DO NOT give generic advice ("add a specific example"). You MUST model a concrete illustration: name a specific country/region, a specific group of people, and a concrete action or outcome (e.g. "university students in Finland...", "smallholder farmers in the Mekong Delta..."). Do not fabricate statistics.`;
```

Nối `TASK_2_EXAMPLE_RULE` vào cuối block Task 2 idea-depth (trong nhánh else, sau bullet "When ideaDevelopment or exampleQuality is weak..."), giữ nguyên các bullet có sẵn.

## Implementation Steps

1. Viết 2 test → chạy → FAIL.
2. Thêm constant `TASK_2_EXAMPLE_RULE`.
3. Nối rule vào block Task 2 idea-depth (nhánh else, dòng ~208).
4. Chạy lại → PASS.

## Validation

- Narrow: test file grading prompt → test mới xanh; test "consequence depth only for Task 2" và test Task 1 sub-criteria không đỏ.
- Broaden: `pnpm --filter @writebuddy/api test`.

## Risks & rollback

- Risk: rule làm AI thêm ví dụ bịa vào feedback → wording đã cấm "Do not fabricate statistics"; ví dụ minh hoạ là gợi ý cho học viên, không phải claim trong bài.
- Rollback: revert commit.

## Success Criteria

- [x] Test mới PASS; test cũ không regress.
- [x] `TASK_2_EXAMPLE_RULE` tồn tại; nhánh Task 1 không chứa rule.
