---
title: "Fix rewrite repair prompt conflict cho word_over_max"
description: "Loại mâu thuẫn chỉ dẫn expand/shorten ở repair prompt để giảm lỗi ValidatedWritingGenerationError khi gặp word_over_max."
status: in-progress
priority: P1
effort: 2h
issue: 105
branch: fix/issue-105-rewrite-word-over-max
tags: [bugfix, backend, prompt, grading]
created: 2026-07-28
---

# Fix rewrite repair prompt conflict cho word_over_max

GitHub: https://github.com/vinh19410/Ieltswritingaigrader/issues/105

## Outcome

Repair prompt không còn yêu cầu vừa rút gọn vừa mở rộng khi issue là `word_over_max`; retry tập trung sửa đúng lỗi độ dài/cấu trúc và giảm xác suất fail sau 1 lần repair.

## Scope

- Chỉ đổi logic build repair text trong `apps/api/src/grading/grading-rewrite-prompt-builder.ts`.
- Thêm test regression ở `apps/api/src/grading/grading-generated-rewrite-response.test.ts`.
- Không thay đổi public API contract, không đổi vòng lặp retry.

## Acceptance Criteria

- [ ] Khi repair issue chứa `word_over_max`, prompt user KHÔNG chứa `Expand to at least 260 words`.
- [ ] Khi repair issue chứa `word_under_min`/`body_sentence_count`, prompt vẫn giữ chỉ dẫn expand hiện tại.
- [ ] Unit test file grading rewrite pass.

## Validation

- Run: `pnpm --filter @writebuddy/api test -- grading-generated-rewrite-response.test.ts`

## Open Questions

None.
