---
phase: 4
title: "Docs + final verification"
status: pending
priority: P2
effort: "0.5d"
dependencies: [3]
---

# Phase 4: Docs + final verification

## Overview
Cập nhật docs mặt user-visible (README admin console section, project changelog), chạy full verification suite, smoke thủ niệm flow end-to-end trên dev DB, mở PR.

## Requirements
- Functional:
  - README: section "Writing Question Importer" / admin console mô tả — bổ sung 1-2 câu: admin có thể generate + review 3 AI surface trước khi publish từ `/admin/questions` (dialog AI Review), publish warning khi thiếu surface.
  - `docs/project-changelog.md`: entry mới theo format hiện có.
  - Full verification: `pnpm run typecheck`, `pnpm test`, `pnpm run check` (nếu script tồn tại và ổn định).
  - Smoke dev DB (bắt buộc trước khi kết thúc phase): chọn 1 câu hỏi draft → generate 3 surface qua admin UI → review dialog render đủ (guide đủ các loại section) → public GET vẫn 404 → publish → public GET trả cache tức thì (không generate lại) → badge ✓ đủ 3. Nếu có câu hỏi legacy `sampleEssay`: verify badge ✓ + nhãn "legacy" trong dialog.
- Non-functional: không đổi docs deployment (không có thay đổi infra/env).

## Related Code Files
- Modify: `README.md` (admin console paragraph)
- Modify: `docs/project-changelog.md`

## Implementation Steps
1. Cập nhật README + changelog (đọc file trước khi sửa).
2. Chạy full test + typecheck; fix regressions nếu có.
3. Smoke end-to-end trên dev DB theo Requirements.
4. Commit conventional theo phase, mở PR vào `develop`, đánh label plan issue (điền issue number vào `plan.md` frontmatter khi có).

## Success Criteria
- [ ] Docs cập nhật, claims khớp hành vi thực (verify sau smoke)
- [ ] Toàn bộ test + typecheck green
- [ ] Smoke flow pass đủ 5 bước trên (kể cả public 404 cho draft và cache-hit sau publish)
- [ ] PR mở, CI green

## Risk Assessment
- Smoke cần OpenAI key + dev DB có draft question — nếu env thiếu: ghi rõ bước bỏ lỡ trong report, không tự造假 kết quả. Signal: skip smoke → pha này DONE_WITH_CONCERNS.
- Public cache-hit assertion có thể fail nếu sourceHash tính khác giữa admin generate và public read path — phải cùng một hàm `createSampleSourceHash`; signal: public GET generate lại sau publish → debug hash input, không workaround bằng force.
