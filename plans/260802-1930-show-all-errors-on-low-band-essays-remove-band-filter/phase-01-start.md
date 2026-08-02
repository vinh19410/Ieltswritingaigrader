---
title: "Phase 1: Bỏ band filter khỏi pipeline + dọn dead code/test"
status: done
---

# Phase 1: Bỏ band filter khỏi pipeline + dọn dead code/test

## Overview

Bỏ `filterErrorsByBand` khỏi pipeline chuẩn hóa lỗi để mọi band hiện đủ lỗi (gồm `minor`/`low`), rồi xóa hàm + test đã thành dead code. Pipeline còn lại: `align → deriveCriterion(task1) → dedup`.

## Requirements

- [ ] Bài band ≤6.0 giữ lại lỗi `minor`/`low` (không còn bị strip).
- [ ] Bài band >6.0 giữ nguyên hành vi (vốn đã hiện đủ) — không hồi quy.
- [ ] Không còn import/reference `filterErrorsByBand` nào (kể cả trong test).
- [ ] Không đổi prompt, schema, contracts, UI.

## Architecture

Pipeline mới trong `prepareGradingErrors`:

```ts
const aligned = alignGrammarErrorsToEssay(essay.content, errors);
const withCriteria = essay.task === 'task1'
  ? applyTask1ErrorCriterionDerivation(aligned)
  : aligned;
return dedupeAlignedGrammarErrors(withCriteria); // bỏ filterErrorsByBand(...)
```

`overallBand` chỉ được `prepareGradingErrors` dùng cho filter này → sau khi bỏ filter, param `overallBand` thành thừa: bỏ khỏi signature và khỏi call site. Biến `overallBand` vẫn dùng ở chỗ khác (`gradingResult.overallBand`, persist) — giữ nguyên.

## Related Code Files

- Modify: `apps/api/src/grading/grading.service.ts`
  - Bỏ `filterErrorsByBand` khỏi import (dòng ~24).
  - `prepareGradingErrors` (dòng ~239–247): bỏ call `filterErrorsByBand`, bỏ param `overallBand`.
  - Call site (dòng ~180): `this.prepareGradingErrors(essay, validatedResponse.errors)` — bỏ arg `overallBand`.
- Modify: `apps/api/src/grading/grading-error-normalization.ts`
  - Xóa JSDoc + hàm `filterErrorsByBand` (dòng ~88–114).
- Modify: `apps/api/src/grading/grading-error-normalization.test.ts`
  - Xóa import `filterErrorsByBand` (dòng ~7).
  - Xóa nguyên `describe('filterErrorsByBand', …)` (dòng ~228–387).

## Implementation Steps

1. Sửa `grading.service.ts`: bỏ call + param `overallBand` trong `prepareGradingErrors`; cập nhật call site; bỏ khỏi import.
2. Xóa hàm `filterErrorsByBand` trong `grading-error-normalization.ts`.
3. Xóa import + describe-block test `filterErrorsByBand` trong file test.
4. Grep xác nhận `filterErrorsByBand` chỉ còn 0 kết quả trong `apps/` và `packages/` (trừ build artifacts).
5. Cân nhắc thêm 1 test khẳng định: essay band 5 với hỗn hợp severity → `prepareGradingErrors`/`dedupe` giữ lại cả `minor`/`low` (regression guard cho quyết định này). Đặt trong `grading.service.spec.ts` hoặc `grading-error-normalization.test.ts`.

## Todo

- [ ] Gỡ `filterErrorsByBand` khỏi pipeline (service)
- [ ] Xóa hàm dead code (normalization)
- [ ] Xóa test block + import
- [ ] Regression test: band thấp giữ minor/low
- [ ] Grep sạch reference

## Validation

```bash
# focused first
pnpm --filter @writebuddy/api test -- grading-error-normalization grading.service
# broaden nếu cần
pnpm --filter @writebuddy/api test
pnpm --filter @writebuddy/api typecheck
grep -rn "filterErrorsByBand" apps packages | grep -v node_modules
```

## Success Criteria

- [ ] `grep filterErrorsByBand` = 0 kết quả (ngoài build artifacts).
- [ ] Test suite api xanh, typecheck sạch.
- [ ] Regression test chứng minh band ≤6.0 giữ minor/low.

## Risk Assessment

- **Rủi ro UX** (thấp): bài band thấp giờ hiện nhiều lỗi hơn — có thể "quá tải" học viên. Đây đúng là ý định của user ("hiện đủ lỗi"). Prompt đã có DIVERSITY cap (không 3+ lỗi cùng sub-type) và target ~10 nên số lượng vẫn có trần mềm. Mitigation: nếu sau này thấy nhiễu, tinh chỉnh ở prompt chứ không tái áp filter theo band.
- **Rủi ro hồi quy** (thấp): thay đổi thuần loại bỏ; band >6.0 vốn không bị filter nên không đổi. Test bao phủ.
- Rollback: revert commit.
