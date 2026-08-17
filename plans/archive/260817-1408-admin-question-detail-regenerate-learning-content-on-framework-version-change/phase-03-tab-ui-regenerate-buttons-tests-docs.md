---
phase: 3
title: "Tests + docs + final verification"
status: pending
priority: P2
effort: "2h"
dependencies: [2]
---

# Phase 3: Tests + docs + final verification

## Overview
Test coverage cho visibility matrix + mutation invalidation, cập nhật docs liên quan admin console, và verification toàn diện trước handoff.

## Requirements
- Functional:
  - Unit tests `shouldShowRegenerateButton`: full matrix — guide/collocations × {current, stale, empty}; essay × {current, stale, legacy, empty}; archived × mỗi state hiển thị → disabled.
  - Component test `RegenerateSurfaceButton`: confirm dialog hiện trước khi gọi mutation; click confirm → `mutateAsync` gọi 1 lần; double-click khi pending bị chặn.
  - Hook/mutation test (pattern `apps/web/src/app/components/admin-question-learning-content.test.ts`): success → invalidate các key `["admin","question-surface",id,*]` + `["admin","question",id]` + list; error → invalidate Vẫn chạy.
  - Tab integration (render với mock query data): essay empty có nút; guide stale có nút; guide empty KHÔNG có nút; copy mới hiển thị đúng.
  - Regression: toàn bộ test hiện có của 3 tab + mutations green — không weakening test cũ.
- Non-functional:
  - `pnpm run typecheck` + `pnpm test` (ít nhất `--filter @writebuddy/web` scope affected) green.

## Architecture
Test nằm cạnh component theo convention repo (`*.test.tsx`/`*.test.ts` trong `apps/web/src/app/components/`). Không test layer API thật (endpoint thuộc plan 0911, đã có test riêng phía API).

## Related Code Files
- Create: `apps/web/src/app/components/admin-question-regenerate-surface-button.test.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-content.test.ts` (thêm cases tab integration + copy)
- Modify (docs): `docs/codebase-summary.md` (admin console: thêm đoạn ngắn về nút regenerate + behavior version-change) — chỉ khi section admin console tồn tại; ngoài ra `README.md` không đụng (không phải user-facing public behavior).

## Implementation Steps
1. Viết test `shouldShowRegenerateButton` matrix (pure, chạy nhanh, viết trước làm spec).
2. Viết component + hook tests theo Requirements.
3. Chạy `pnpm run typecheck` + `pnpm test` affected; fix regressions.
4. Docs sweep: check `docs/codebase-summary.md` có section admin learning content → cập nhật 3–5 dòng; không thì ghi chú "docs impact: none" trong report.
5. Final verification checklist đối chiếu Success Criteria plan.md.

## Success Criteria
- [ ] Test matrix visibility pass 100%
- [ ] Mutation invalidation asserted trên success + error
- [ ] `pnpm run typecheck` + affected `pnpm test` green
- [ ] Docs cập nhật hoặc ghi nhận "impact: none" có lý do

## Risk Assessment
- Mock TanStack Query phiền trong component test → dùng pattern từ `admin-question-learning-content.test.ts` hiện có (renderHook / QueryClient provider test util) — không chế framework test mới.
- Test chậm vì render full tab → ưu tiên pure-function tests cho matrix, chỉ 3–4 component test tối thiểu.
