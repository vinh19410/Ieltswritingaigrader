---
title: "Cap subCriteria scores tại 9.0 theo IELTS band scale"
status: in-progress
priority: P2
mode: fast
created: 2026-08-12
branch: develop
blockedBy: []
blocks: []
---

# Plan: Cap subCriteria scores tại 9.0

## Vấn đề (User Feedback)

User báo lỗi: điểm thành phần `Word Count` trong Task Response hiển thị **10.0**, nhưng theo IELTS chỉ tối đa **9.0**.

Bằng chứng: https://writebuddy.io.vn/shared/gMm7QvHGk8EKzIENNctayQ (screenshot đính kèm — mục Task Response, subCriteria "Word Count" = 10.0).

## Root Cause (đã verify)

`subCriteria` toàn hệ dùng thang 0-10 integer, không khớp IELTS band 0-9. Không có clamp/validate ở tầng nào.

| Layer | File | Vấn đề |
|-------|------|--------|
| Prompt | `apps/api/src/grading/grading-prompt-builder.ts:181` | LLM instruction: `"<key>": <integer 0-10>` |
| Prompt | `apps/api/src/grading/grading-prompt-builder.ts:330` | `Score each sub-criterion on an integer 0-10 scale.` |
| Prompt | `apps/api/src/grading/grading-prompt-builder.ts:350` | `subCriteria: object with ... integer scores 0-10` |
| Schema | `packages/contracts/src/grading-contracts.ts:81` | `z.number().min(0).max(10)` cho phép tới 10 |
| Display | `apps/web/src/app/components/grading-sub-criteria-grid.tsx:71` | Render `score.toFixed(1)` không clamp |

Band cha (`taskResponse.band`, `coherenceCohesion.band`, v.v.) đã đúng: `z.number().min(4).max(9)` + prompt "integer 4-9". Chỉ `subCriteria` bị sai.

Ngữ cảnh nội bộ: `subCriteria` là chỉ số phụ do app tự phát minh (không nằm trong IELTS descriptor gốc), nhưng vì được hiển thị cạnh band chính và ngầm ám chỉ IELTS scale, thang phải là **0-9 integer** cho nhất quán.

## Outcome

- Điểm subCriteria mới không vượt 9.0.
- Bản ghi cũ (submission lịch sử đã persist với subCriteria = 10) hiển thị max 9.0, không throw parse error.
- Prompt, schema, display cùng thống nhất thang 0-9.

## Non-goals

- Không đổi band cha (đang đúng).
- Không đổi thang chấm sang half-band (giữ integer 0-9 như hiện tại của band cha).
- Không đụng logic tính `overallBand` (band cha không thay đổi).

## Acceptance Criteria

- [x] Prompt builder mô tả subCriteria là `integer 0-9`.
- [x] Zod schema `subCriteriaSchema` clamp giá trị > 9 về 9 khi parse (backward-compat cho record cũ), reject negative/non-numeric.
- [x] `GradingSubCriteriaGrid` clamp hiển thị ≤ 9.0 kể cả khi input > 9.
- [x] Test unit: schema clamp 10 → 9, display clamp 10 → "9.0", backfill builder plan.
- [ ] Chạy lại một essay Task 2 mẫu ở dev — mọi subCriteria ≤ 9. (deploy required)
- [ ] Backfill script chạy trên production `grading_results` collection: mọi `*.subCriteria.*` > 9 → 9. (ops step)
- [ ] Submission lịch sử (URL user báo) sau backfill hiển thị Word Count = 9.0 từ DB thật (không phải display clamp). (ops step)

## Phases

| # | Phase | Effort | Risk | Status |
|---|-------|--------|------|--------|
| 1 | [Prompt + Schema clamp](./phase-01-prompt-and-schema-clamp.md) | 30m | Low | ✅ completed |
| 2 | [Display safety net + Tests](./phase-02-display-clamp-and-tests.md) | 45m | Low | ✅ completed |
| 3 | [Backfill grading_results subCriteria](./phase-03-backfill-grading-results-subcriteria.md) | 1.5h | Medium (đụng prod DB) | ✅ code+test done; ⏳ ops run pending |

## Risk Assessment

- **Historical records có subCriteria = 10**: nếu tighten schema max(9) mà không có preprocess, `criteriaScoreSchema.parse()` sẽ throw khi load submission cũ → 500 error page. Mitigation: schema dùng `z.preprocess` để clamp trước validate; backfill (Phase 3) làm sạch dữ liệu vĩnh viễn.
- **LLM có thể vẫn output 10 do quán tính**: nếu prompt fix chưa đủ, display clamp + schema clamp là safety net.
- **Backup DB trước khi apply backfill (Phase 3)**: bắt buộc theo user rule. Nếu skip, không có đường rollback nếu update sai path.
- **Không phá vỡ band chính**: chỉ đụng subCriteria, band `4-9` giữ nguyên.
- **Backfill idempotent**: chạy nhiều lần vẫn cho cùng kết quả (chỉ update doc có value > 9). An toàn re-run.

## Files liên quan

Modify:
- `apps/api/src/grading/grading-prompt-builder.ts`
- `packages/contracts/src/grading-contracts.ts`
- `apps/web/src/app/components/grading-sub-criteria-grid.tsx`

Create:
- `apps/api/src/scripts/backfill-grading-subcriteria-cap-at-9.ts` (migration script)
- `apps/api/src/scripts/backfill-grading-subcriteria-cap-at-9.test.ts` (unit test cho plan builder)

Add test files:
- `packages/contracts/src/grading-contracts.test.ts` (nếu chưa có, hoặc thêm case vào file test hiện có)
- `apps/web/test/grading-sub-criteria-grid.test.tsx` (component test)

## Verification

1. `pnpm --filter @writebuddy/contracts test` (schema clamp).
2. `pnpm --filter web test` (display clamp).
3. `pnpm --filter api test grading-prompt-builder` (prompt text).
4. `pnpm --filter api test backfill-grading-subcriteria-cap-at-9` (plan builder unit test).
5. Manual: chạy dev API + web, submit Task 2 essay, kiểm subCriteria ≤ 9.
6. Dry-run backfill trên dev DB → confirm report count & sample paths.
7. Backup prod → chạy backfill với `--apply` → verify: query `grading_results` không còn document nào có `taskResponse.subCriteria.<key> > 9` (và các criterion còn lại).
8. Mở URL user báo trên prod, verify Word Count hiển thị 9.0.

## Open Questions

_Không còn._
