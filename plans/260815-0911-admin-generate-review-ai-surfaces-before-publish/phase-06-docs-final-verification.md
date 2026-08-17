---
phase: 6
title: "Docs + final verification"
status: pending
priority: P2
effort: "0.5d"
dependencies: [3, 5]
---

# Phase 6: Docs + final verification

## Overview
Cập nhật docs mặt user-visible (README admin console section, project changelog), chạy full verification suite, smoke end-to-end trên dev DB (cả flow pre-publish lẫn regenerate theo framework mới), mở PR.

## Requirements
- Functional:
  - README: section "Writing Question Importer" / admin console mô tả — bổ sung 1–2 câu: admin generate + review 3 AI surface trước khi publish từ `/admin/questions` (edit page tabs, không dialog), publish warning khi thiếu surface, và nút "Tạo lại theo framework hiện tại" khi surface stale/legacy/empty sau framework version đổi.
  - `docs/project-changelog.md`: entry mới theo format hiện có (gồm regenerate button).
  - `docs/codebase-summary.md`: section admin learning content nếu có — 3–5 dòng về nút regenerate + semantics visibility (essay stale/legacy/empty; guide/collocations stale); nếu không có section phù hợp, ghi "docs impact: none" trong report.
  - Full verification: `pnpm run typecheck`, `pnpm test`, `pnpm run check` (nếu script tồn tại và ổn định).
  - Smoke dev DB (bắt buộc trước khi kết thúc phase):
    - **Flow pre-publish:** chọn 1 câu hỏi draft → generate 3 surface qua admin UI trên edit page → review trên 3 tab (guide đủ các loại section) → public GET vẫn 404 → publish → public GET trả cache tức thì (không generate lại) → badge ✓ đủ 3.
    - **Flow regenerate (framework version đổi):** câu hỏi published có cache stale/legacy → tab hiện nút "Tạo lại theo framework hiện tại" → confirm → spinner → refetch → banner stale/legacy biến mất, `validity: current`; regen guide → essay tab flip stale → essay regenerate OK. Nếu có câu hỏi legacy `sampleEssay`: verify nút regenerate migrate sang framework entry.
  - Non-functional: không đổi docs deployment (không có thay đổi infra/env).

## Related Code Files
- Modify: `README.md` (admin console paragraph)
- Modify: `docs/project-changelog.md`
- Modify (nếu applicable): `docs/codebase-summary.md`

## Implementation Steps
1. Cập nhật README + changelog (+ codebase-summary nếu applicable; đọc file trước khi sửa).
2. Chạy full test + typecheck; fix regressions nếu có.
3. Smoke end-to-end trên dev DB theo Requirements (2 flow).
4. Commit conventional theo phase, mở PR vào `develop`, link issue #196 trong PR body.

## Success Criteria
- [x] Docs cập nhật, claims khớp hành vi thực (verify sau smoke)
- [x] Toàn bộ test + typecheck green
- [ ] Smoke cả 2 flow pass (pre-publish 5 bước + regenerate theo framework version đổi, kể cả public 404 cho draft và cache-hit sau publish) — chưa chạy live AI; ghi trên PR
- [x] PR mở, CI green

## Risk Assessment
- Smoke cần OpenAI key + dev DB có draft question + câu hỏi có cache stale/legacy — nếu env/thiếu data: ghi rõ bước bỏ lỡ trong report, không tự bịa kết quả. Signal: skip smoke → phase này DONE_WITH_CONCERNS.
- Public cache-hit assertion có thể fail nếu sourceHash tính khác giữa admin generate và public read path — phải cùng một hàm `createSampleSourceHash`; signal: public GET generate lại sau publish → debug hash input, không workaround bằng force.
