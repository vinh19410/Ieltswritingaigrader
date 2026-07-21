---
title: "Phase 4: Grading-evals fixture and guards"
status: todo
---

# Phase 4: Grading-evals fixture and guards

## Overview

Nghiệm thu định tính + regression guard cho 3 thay đổi prompt. Thêm ≥1 fixture Task 1 **single-timepoint**; qualitative/keyword checks; band-accuracy regression guard. Unit test là hard gate; live eval (`eval:grading`) là optional/manual vì cần `OPENAI_API_KEY`.

**Dependency:** blockedBy Phase 1–3 (nghiệm thu sau khi 3 surface đã sửa).

## Context

- `apps/api/src/grading-evals/fixtures/sample-cases.json` — 3 case hiện có:
  - `task1-band8-opinion-001` (task1)
  - `task1-band55-line-001` (task1, line graph = **nhiều mốc** 2010–2020)
  - `task2-band7-discussion-001` (task2)
  - → **Thiếu Task 1 single-timepoint** (1 năm / 1 mốc).
- Case schema (keys): `id, task, type, question, essay, target{overallBand,taskResponse,coherenceCohesion,lexicalResource,grammaticalRange}, teacherNotes, expectedIssueTags`.
- `grading-eval-feedback-metrics.ts` — hiện: `computeQuoteAlignmentRate`, `countFeedbackItems`, `countVocabularyEnhancements`, `hasVocabularyEnhancements`. Không bắt được thay đổi định tính.
- Commands (README): `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run`.

## Pre-merge A/B gate (bắt buộc trước khi merge)

- Nếu có `OPENAI_API_KEY`: chạy grading-evals A/B MỘT lần (baseline `develop` vs after) trên cùng fixtures, **paste số band-accuracy (before/after) vào eval report** trong `plans/reports/` — coi đây là manual merge gate. Điều kiện qua: band accuracy after ≥ baseline.
- Nếu KHÔNG có key: ghi nhận là **external blocker** trong report (merge cần người có key chạy A/B), KHÔNG hạ chuẩn/nới unit test để bù. Unit test vẫn là hard gate độc lập.

## Requirements

- [x] Thêm ≥1 fixture Task 1 single-timepoint (vd bar chart 1 năm, nhiều category) vào `sample-cases.json` (synthetic, không dùng learner data thật — theo README).
- [x] Pre-merge A/B gate: chạy + paste band-accuracy vào eval report nếu có key; nếu không, ghi external blocker (không nới unit test).
- [x] Thêm keyword/qualitative check nhẹ vào `grading-eval-feedback-metrics.ts` (unit-testable, không cần API):
  - Task 1: feedback nhắc paraphrase + chọn đúng loại ngôn ngữ theo số mốc (keyword trend vs comparison).
  - Task 2: suggestion chứa dấu hiệu cụ thể (tên quốc gia/nhóm đối tượng) — heuristic keyword.
- [x] Document band-accuracy regression guard: A/B (before/after) trên cùng fixtures, band accuracy KHÔNG tụt so baseline. Ghi rõ đây là manual/optional gate cần `OPENAI_API_KEY`.
- [x] Unit test cho helper metric mới (nếu thêm) chạy không cần API/Mongo.

## TDD — test trước (nếu thêm helper metric)

Nếu thêm helper (vd `hasConcreteExampleSignal(row)`, `hasTimepointLanguageMatch(evalCase, row)`), viết unit test trước ở `grading-evals/*.test.ts` với `parsedOutput` giả:

```ts
it('detects concrete example signal in Task 2 suggestions', () => {
  const row = { parsedOutput: { taskResponse: { suggestions: [
    { problem: 'x', fix: 'university students in Finland delayed graduation', explanation: '...' },
  ] } } } as any;
  assert.equal(hasConcreteExampleSignal(row), true);
});
```

Chạy → FAIL → implement helper → PASS. (Nếu quyết định giữ check hoàn toàn manual/keyword-grep, bỏ helper và chỉ document — KISS.)

## New fixture (append to sample-cases.json)

```json
{
  "id": "task1-band6-bar-singleyear-001",
  "task": "task1",
  "type": "bar chart",
  "question": "The bar chart below shows the amount of money spent on five categories by households in one country in 2019. Summarise the information by selecting and reporting the main features.",
  "essay": "The bar chart shows the money spent on five categories in 2019. Housing had the highest spending at about 40 percent. Food was the second, around 25 percent. Transport and education were similar, both near 15 percent. The number of spending on leisure was the lowest at only 5 percent.",
  "target": {
    "overallBand": 6,
    "taskResponse": 6,
    "coherenceCohesion": 6,
    "lexicalResource": 6,
    "grammaticalRange": 5.5
  },
  "teacherNotes": "Synthetic smoke case. Single time point (2019) -> expects COMPARISON language, NOT trend language.",
  "expectedIssueTags": [
    "repeated-subject",
    "comparison-language"
  ]
}
```

## Implementation Steps

1. Append fixture single-timepoint vào `sample-cases.json`; verify JSON hợp lệ (`python3 -m json.tool` / load-eval-cases test hiện có vẫn parse).
2. (Optional, nếu thêm helper) viết test helper metric → FAIL → implement trong `grading-eval-feedback-metrics.ts` → PASS.
3. Document trong plan/report: quy trình A/B baseline→after + band-accuracy regression guard, đánh dấu manual/optional.
4. Chạy `pnpm --filter @writebuddy/api test` (unit hard gate).
5. (Manual, optional) `eval:grading --dry-run` để smoke fixture parse; live A/B khi có OPENAI_API_KEY.

## Validation

- Hard gate: `pnpm --filter @writebuddy/api test` xanh (gồm `load-grading-eval-cases.test.ts` vẫn parse fixtures mới).
- Optional: `eval:grading -- --input .../sample-cases.json --dry-run` không lỗi.
- Manual A/B: band accuracy after ≥ baseline.

## Risks & rollback

- Risk: fixture mới làm test load-eval-cases đỏ do sai schema → verify keys khớp case mẫu trước commit.
- Risk: live eval không chạy được trong pipeline (thiếu key) → đã hạ xuống optional; unit test là gate thật.
- Rollback: xoá fixture + revert helper.

## Success Criteria

- [x] `sample-cases.json` có ≥1 case Task 1 single-timepoint, JSON hợp lệ, load-eval-cases test xanh.
- [x] Qualitative/keyword check tồn tại (helper unit-tested hoặc documented manual procedure).
- [x] Band-accuracy regression guard documented (manual/optional, cần OPENAI_API_KEY).
- [x] `pnpm --filter @writebuddy/api test` xanh.
