---
title: "Phase 3: Improved essay Task 2 body framework"
status: todo
---

# Phase 3: Improved essay Task 2 body framework

## Overview

Trong `grading-rewrite-prompt-builder.ts` (improved essay), ép cấu trúc body Task 2: `topic sentence → idea1(explanation/example/effect) → idea2(...)`, với "controlled expansion" (chỉ thêm 1 ví dụ khi bài gốc thiếu). Tách constant `TASK_2_BODY_FRAMEWORK` và chèn theo nhánh `isTask1`. **Reconcile mâu thuẫn nội bộ**: ràng buộc tuyệt đối dòng 25 ("Do NOT add statistics, examples, or claims not present in the original") mâu thuẫn với controlled expansion → sửa wording dòng 25.

**Dependency:** độc lập file với Phase 1/2 (khác file) → có thể chạy song song.

## Context

- `apps/api/src/grading-rewrite-prompt-builder.ts`
  - `buildFullEssayRewritePrompt()` dòng 4; `isTask1` dòng 8.
  - Dòng 20: Task 2 preservation — "preserve the student's position... You MUST preserve the student's original main arguments, examples, and position... Never replace the student's chosen examples with different ones." (GIỮ — tương thích với controlled expansion; chỉ cấm THAY THẾ, không cấm BỔ SUNG khi thiếu.)
  - Dòng 24: "Keep a realistic student voice — not a flawless Band 9 model answer." (GIỮ.)
  - **Dòng 25: "Do NOT add statistics, examples, or claims not present in the original essay or question."** ← MÂU THUẪN với "add ONE example if missing". Phải sửa.
- Test file: `apps/api/src/grading-rewrite.service.test.ts` — pattern có sẵn: `buildFullEssayRewritePrompt({content, question, task, type}, bands)` rồi `assert.match(system, /.../)` (xem "requests integer upgraded bands..." dòng ~69).

## Requirements

- [x] Task 2 prompt chứa body framework: topic sentence → idea1 (explanation → example → effect) → idea2 (explanation → example → effect).
- [x] "Controlled expansion": ưu tiên cụ thể hoá ý/ví dụ SẴN CÓ; chỉ khi bài gốc thiếu ví dụ cho một ý mới được thêm ONE ví dụ minh hoạ hợp lý.
- [x] Ví dụ thêm phải được framing **hypothetical illustration** ("for instance, ... might..."), KHÔNG assert là sự thật/số liệu (FIX C1).
- [x] Không đổi lập trường; không bịa số liệu.
- [x] Task 1 KHÔNG chứa body framework.
- [x] Reconcile (FIX C1): dòng 25 không còn cấm tuyệt đối "add examples"; wording mới vẫn cấm statistics/data points/new factual claims MỚI với carve-out DUY NHẤT là 1 ví dụ minh hoạ hypothetical → không còn mâu thuẫn nội bộ.
- [x] Giữ "realistic student voice" (dòng 24).
- [x] Constant `TASK_2_BODY_FRAMEWORK` ở đầu/gần đầu builder.

## TDD — test trước (lock behavior)

**Anchor rule (FIX I1):** mọi assert phải dùng cụm đặc trưng CHỈ có trong block mới. Cấm regex 1-từ generic như `/example/i`, `/explanation/i`, `/effect/i` — chúng match text có sẵn trong rewrite builder → vacuous.

```ts
it('enforces a Task 2 body framework with controlled example expansion', () => {
  const { system } = buildFullEssayRewritePrompt(
    { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
    null,
  );
  assert.match(system, /Task 2 body structure/);
  assert.match(system, /Topic sentence stating the paragraph's main point/);
  assert.match(system, /explanation -> concrete example -> effect\/consequence/);
  assert.match(system, /CONTROLLED expansion/);
  assert.match(system, /only if the original lacks an example for an idea/);
  assert.match(system, /ONE plausible illustration/);
  // hypothetical framing (FIX C1)
  assert.match(system, /hypothetical illustration/);
  assert.match(system, /never as a real event that happened/);
  assert.match(system, /Never change the student's position/);
  assert.match(system, /never fabricate statistics/);
});

it('reconciles the old absolute "do not add examples" constraint (no internal contradiction)', () => {
  const { system } = buildFullEssayRewritePrompt(
    { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
    null,
  );
  // câu cấm tuyệt đối cũ phải biến mất
  assert.doesNotMatch(system, /Do NOT add statistics, examples, or claims not present in the original/);
  // carve-out mới cho phép đúng 1 ví dụ (FIX C1)
  assert.match(system, /with the SINGLE exception of the one illustrative example/);
  // vẫn giữ realistic student voice
  assert.match(system, /realistic student voice/);
});

it('does not add the Task 2 body framework to Task 1 rewrite prompts', () => {
  const { system } = buildFullEssayRewritePrompt(
    { content: 'Essay.', question: 'Question?', task: 'task1', type: 'bar chart' },
    null,
  );
  assert.doesNotMatch(system, /Task 2 body structure/);
  // Task 1 vẫn cấm bịa số liệu như cũ
  assert.match(system, /do NOT invent new data/);
});
```

Chạy → FAIL. Lock.

## Prompt block text (English)

Constant:

```ts
const TASK_2_BODY_FRAMEWORK = `Task 2 body structure — each body paragraph MUST follow:
- Topic sentence stating the paragraph's main point
- Idea 1 + support: explanation -> concrete example -> effect/consequence
- Idea 2 + support: explanation -> concrete example -> effect/consequence
Concrete example handling (CONTROLLED expansion): specify a country/region, a group of people, or a concrete outcome. Prefer sharpening the student's EXISTING ideas/examples; only if the original lacks an example for an idea may you add ONE plausible illustration to complete the structure. Frame any added example as a hypothetical illustration (e.g. "for instance, students in a country like Finland might..."), never as a real event that happened and never as factual data. Never change the student's position; never fabricate statistics.`;
```

Chèn vào `system` theo nhánh: `${isTask1 ? '' : TASK_2_BODY_FRAMEWORK}` (đặt trong danh sách rules của system prompt, sau các rule preservation).

### Reconcile dòng 25 (bắt buộc — FIX C1)

Thay:
```
- Do NOT add statistics, examples, or claims not present in the original essay or question
```
bằng wording tương thích controlled expansion, carve-out ví dụ tường minh + ép framing hypothetical (không assert là sự thật):
```
- Do NOT add statistics, data points, or new factual claims — with the SINGLE exception of the one illustrative example permitted by the Task 2 body-structure rules below. Present any such example as a hypothetical illustration (e.g. "for instance, students in a country like Finland might..."), never as a real event that happened. Never fabricate statistics.
```
Lưu ý:
- Vẫn cấm tuyệt đối statistics/data points/new factual claims MỚI; carve-out DUY NHẤT là 1 ví dụ minh hoạ theo body-structure rules.
- Ví dụ được ép framing "hypothetical illustration ... never as a real event" → không còn là "new factual claim", giải mâu thuẫn nội bộ.
- Task 1 không bị ảnh hưởng: dòng 19 vẫn cấm invent data; body framework + carve-out chỉ chèn cho nhánh Task 2 (`isTask1 ? '' : ...`).

## Implementation Steps

1. Viết 3 test → chạy → FAIL.
2. Thêm constant `TASK_2_BODY_FRAMEWORK`.
3. Chèn `${isTask1 ? '' : TASK_2_BODY_FRAMEWORK}` vào system prompt.
4. Sửa dòng 25 theo mục Reconcile.
5. Chạy lại → PASS.

## Validation

- Narrow: `grading-rewrite.service.test.ts` → 3 test mới xanh; test "requests integer upgraded bands" và các test service (cache/clamp) không đỏ.
- Broaden: `pnpm --filter @writebuddy/api test`.

## Risks & rollback

- **Risk cao — AI bịa ví dụ**: giảm thiểu bằng "prefer existing / only if missing / ONE / no stats / no position change". Nghiệm thu định lượng ở Phase 4 (A/B: không đổi lập trường, không số liệu bịa).
- Risk: cache rewrite cũ vẫn dùng prompt cũ — không sao, chỉ ảnh hưởng generate mới; không invalidate cache.
- Rollback: revert commit; khôi phục dòng 25 nguyên trạng, bỏ constant.

## Success Criteria

- [x] 3 test mới PASS; test rewrite cũ không regress.
- [x] Không còn câu cấm tuyệt đối "Do NOT add ... examples ... not present in the original"; có carve-out "SINGLE exception ... illustrative example" + framing "hypothetical illustration / never as a real event"; giữ realistic student voice; Task 1 không bị body framework.
