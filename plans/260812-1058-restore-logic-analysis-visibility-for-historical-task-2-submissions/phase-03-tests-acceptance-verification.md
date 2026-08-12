---
title: "Phase 3: Tests + acceptance verification"
status: todo
priority: P1
effort: "1h"
dependencies: [2]
---

# Phase 3: Tests + acceptance verification

## Overview

Regression-safe: 4-case unit matrix cho `GradingLogicAnalysisSection`, compose test cho cả 2 detail view surface, manual acceptance trên dev, kongming pre-ship review.

## Requirements

- [ ] Phase 2 code merged locally, typecheck + lint pass
- [ ] Ít nhất 1 submissionId historical Task 2 từ Phase 1 để manual test
- [ ] Dev server chạy được (`pnpm run dev`)

## Related Code Files

- Create hoặc extend: `apps/web/test/grading-logic-analysis-section.test.tsx` — unit test 4 case
- Create hoặc extend: test compose cho `SubmissionDetailView` (user surface)
- Create hoặc extend: test compose cho `AdminSubmissionDetailView` (admin surface, `readOnly`)

## Implementation Steps

1. **Unit test matrix** — `apps/web/test/grading-logic-analysis-section.test.tsx`:
   | Case | task | logicAnalysis | Expect |
   |------|------|---------------|--------|
   | Task 2 với data | `"task2"` | `[{...}, {...}]` | 3-cột logic-chain render, KHÔNG placeholder |
   | Task 2 thiếu data | `"task2"` | `undefined` | Title + placeholder body render, KHÔNG cards |
   | Task 2 empty array | `"task2"` | `[]` | Title + placeholder body render, KHÔNG cards |
   | Task 1 thiếu data | `"task1"` | `undefined` | `return null` — không có DOM output |
   | Task undefined thiếu data | `undefined` | `undefined` | `return null` — fail-closed |
   | Task undefined có data (edge) | `undefined` | `[{...}]` | 3-cột render (bảo toàn data lịch sử) |

2. **Compose test — user surface** — mock `SubmissionDetail` với `essay.task === 'task2'` + `gradingResult.logicAnalysis === undefined`:
   - Render `SubmissionDetailView`
   - Assert placeholder body text hiển thị
   - Assert 3-cột cards KHÔNG render

3. **Compose test — admin surface** — mock same fixture:
   - Render `AdminSubmissionDetailView` với `readOnly`
   - Assert placeholder body text hiển thị
   - Assert `stripRewriteFieldsForAdminView` KHÔNG chạm placeholder branch

4. **Regression guard** — chạy full suite:
   ```bash
   pnpm --filter @writebuddy/web test
   pnpm --filter @writebuddy/contracts test
   pnpm run typecheck
   ```
   Không expect test nào fail; nếu có test cũ assert "logicAnalysis section KHÔNG render khi thiếu data cho Task 2", cập nhật để reflect placeholder mới.

5. **Manual acceptance trên dev** — dùng submissionId historical Task 2 từ Phase 1 probe 2:
   - [ ] Mở `http://localhost:9000/submissions/<id>` với user login owner → thấy placeholder card
   - [ ] Mở `http://localhost:9000/admin/users/<userId>/submissions/<id>` với admin login → thấy cùng placeholder
   - [ ] Chấm bài Task 2 mới → mở submission mới đó → thấy 3-cột logic-chain, KHÔNG placeholder
   - [ ] Mở 1 submission Task 1 bất kỳ → KHÔNG có placeholder / title logicAnalysis
   - [ ] Snapshot 2-3 screenshot lưu `plans/reports/visuals/logic-analysis-placeholder-*.png`

6. **Kongming pre-ship review checkpoint** (`--advice`): spawn kongming với summary code change + test results + screenshot paths, xin verdict trước khi tạo PR. Ghi advice vào `plans/reports/kongming-advice-260812-1058-preship.md`.

## Todo

- [ ] 6 unit test case cho `grading-logic-analysis-section.tsx` viết + pass
- [ ] Compose test user surface pass
- [ ] Compose test admin surface pass
- [ ] `pnpm --filter @writebuddy/web test` full suite pass
- [ ] `pnpm --filter @writebuddy/contracts test` pass
- [ ] `pnpm run typecheck` root pass
- [ ] Manual acceptance 4 case tick hết
- [ ] Screenshot lưu vào `plans/reports/visuals/`
- [ ] Kongming pre-ship review + ghi advice
- [ ] Update GitHub issue với screenshot + link report

## Success Criteria

- [ ] 6 unit case pass
- [ ] 2 compose test pass (user + admin)
- [ ] Full web test suite pass, contracts test suite pass, typecheck pass
- [ ] Manual 4-case checklist tick hết trên dev
- [ ] Kongming pre-ship verdict = GO
- [ ] Screenshots kèm PR body / issue comment

## Rollback

Test-only phase. Rollback = xóa test file mới thêm; code fix từ Phase 2 vẫn giữ.
