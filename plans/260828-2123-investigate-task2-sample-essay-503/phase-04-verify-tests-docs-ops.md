---
title: "Phase 4: Verify, tests, docs & ops"
status: in-progress
priority: P2
effort: "~2h"
dependencies: [3]
---

# Phase 4: Verify, tests, docs & ops

## Overview

Khoá regression bằng test, verify trên production, cập nhật tài liệu vận hành với failure-mode mới (nếu có), và xử lý 2 việc phát hiện kèm theo: Render service suspended và đối chiếu với plan echo-guard.

## Requirements

- Test phải chạy xanh: focused suite trước, rồi `pnpm --filter @writebuddy/api test` + `pnpm run typecheck`.
- Docs chỉ cập nhật phần ảnh hưởng user-visible/operator-visible.

## Related Code Files

- Modify: `docs/deployment-guide.md` (failure-mode table) nếu root cause là lớp lỗi mới
- Modify: `docs/project-changelog.md` nếu behavior thay đổi
- Modify: `plans/260827-2035-writing-guide-template-echo-guard/plan.md` (ghi chú liên kết nếu H2 xác nhận)

## Implementation Steps

1. **Verify production:** deploy lên VPS theo runbook → curl `sample-essay` cho `...80c`, `...804` → 200; gọi lần 2 → <1s cache-hit; spot-check ≥5 câu task2 khác (kèm vài task1 để chắc không hồi quy).
2. **Test suite:** chạy focused tests của `writing-questions` + `ielts-writing-framework`, rồi full api suite + typecheck; không weaken test cũ.
3. **Docs:** thêm row failure-mode vào `docs/deployment-guide.md` (triệu chứng 503 JSON, đường chẩn đoán `ai_usage_logs`, lệnh reproduce) nếu là lớp lỗi mới; log quyết định vào changelog nếu behavior đổi.
4. **Ops — Render suspension:** báo operator quyết định: re-enable Render (billing/free-tier) hay loại bỏ Render deploy path (render.yaml + docs tham chiếu). Không tự xử lý tài khoản Render.
5. **Cross-plan reconciliation:** nếu H2 xác nhận — cập nhật plan `260827-2035` phase 3 với bài học "guide invalidate cần xử lý đồng bộ cache phụ thuộc essay" và liên kết evidence report; ngược lại chỉ ghi cross-reference.

## Todo

- [ ] Prod verify: 2 câu hỏi lỗi → 200 + cache-hit; spot-check 5+ câu
- [ ] Full api tests + typecheck xanh
- [ ] Docs failure-mode / changelog cập nhật (nếu cần)
- [ ] Render suspension: report + quyết định operator ghi nhận
- [ ] Cross-plan note cho `260827-2035` (nếu H2)

## Success Criteria

- [ ] Không còn 503 sample-essay trên production sau deploy fix.
- [ ] Suite test xanh, regression test cho root cause có trong repo.
- [ ] Docs + reports cập nhật; Render issue có chủ sở hữu quyết định tiếp theo.

## Risk Assessment

- Deploy VPS theo runbook có thể cần operator (không tự deploy nếu session không có quyền) → giao runbook rõ, đánh dấu BLOCKED phần deploy và chờ operator.
