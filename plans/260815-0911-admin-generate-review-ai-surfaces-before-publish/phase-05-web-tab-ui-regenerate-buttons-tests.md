---
phase: 5
title: "Web tab UI: RegenerateSurfaceButton + confirm dialog + tests"
status: pending
priority: P1
effort: "5h"
dependencies: [4]
---

# Phase 5: Web tab UI — RegenerateSurfaceButton + confirm dialog + tests

> Absorbed từ plan `260817-1408-...` phases 2+3 (issue #218 gộp vào plan này 2026-08-17). Đây chính là "Generate UI follow-up" mà phase 3 của plan này từng hoãn.

## Overview
Nút "Tạo lại theo framework hiện tại" per-surface trên 3 tab learning content của `/admin/questions/$questionId`, kèm confirm dialog (spend + cascade), copy updates theo state, và full test coverage (visibility matrix + mutation invalidation).

## Requirements
- Functional:
  - Shared component `RegenerateSurfaceButton` (file riêng, kebab-case): props `{ kind, questionId, disabled, pending, onConfirm }`; Button + AlertDialog confirm. Copy confirm: cảnh báo tốn token AI (~15–60s, essay ~90s lạnh) + với guide/collocations: "bài mẫu sẽ lệch anchor (stale) — có thể cần tạo lại ở tab Bài mẫu".
  - **Placement (red-team 2026-08-17 — khôi phục Goal 1):**
    - Guide + collocations: `stale` **hoặc empty** (`!query.data` / 404). Copy empty: nút "Tạo theo framework hiện tại" (first-generate, no force).
    - Essay: `stale` **hoặc** `legacy` **hoặc** empty. **Disabled** (và API 409) khi guide/collocations chưa `current` — không mega-request.
    - Thread `status` vào essay tab (`admin-question-learning-surfaces.tsx:45-47` hiện thiếu).
  - `disabled` khi `archived`.
  - Pending: label "Đang tạo... (~15–60s)"; disable Save / Re-anchor / generate **mọi tab** (forceMount giữ draft — sibling tab vẫn sống). Không khóa đọc.
  - Copy: essay empty riêng — "Chưa có bài mẫu ở framework hiện tại. Tạo sau khi hướng dẫn (và collocations) đã current."; G/C empty — "Chưa có cache. Dùng nút bên dưới để tạo (tốn token AI)."; stale banner + regenerate; legacy + migrate.
  - Sau POST: mutation đã invalidate (phase 4) → tab tự refetch; KHÔNG set local state nội dung từ response (query cache là nguồn duy nhất). Draft edit reset tự nhiên qua resetKey `generatedAt` của `useSurfaceDraft`.
  - **Tests (absorbed từ 218 phase 3):**
    - Unit `shouldShowRegenerateButton`: G/C × {current=ẩn, stale=hiện, empty=hiện}; essay × {current=ẩn, stale/legacy/empty=hiện}; archived × mỗi state hiện → disabled; essay hiện nhưng disabled khi G/C chưa current.
    - Component: confirm dialog hiện trước mutation; confirm → `mutateAsync` 1 lần; double-click pending bị chặn.
    - Mutation: success + error đều invalidate các key surface/question/list (pattern `admin-question-learning-content.test.ts`).
    - Tab integration (mock query): essay empty có nút; guide stale có nút; guide empty KHÔNG; copy mới đúng.
- Non-functional:
  - Component ≤ ~150 dòng; tab files giữ dưới 200 dòng (AGENTS modularization).
  - Không test layer API thật (đã có test riêng phase 2).

## Architecture
`RegenerateSurfaceButton` (mới) → `useAdminQuestionMutations().regenerate<Kind>Mutation.mutateAsync` (phase 4) → confirm AlertDialog trước khi gọi. Visibility là pure function `shouldShowRegenerateButton(kind, state)` — export để unit test matrix không cần render.

## Related Code Files
- Create: `apps/web/src/app/components/admin-question-regenerate-surface-button.tsx`
- Create: `apps/web/src/app/components/admin-question-regenerate-surface-button.test.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-surface-shared.tsx` (essay empty copy tách riêng + export `shouldShowRegenerateButton`)
- Modify: `apps/web/src/app/components/admin-question-learning-guide-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-collocations-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-surfaces.tsx` (thread `status` prop nếu thiếu)
- Modify: `apps/web/src/app/components/admin-question-learning-content.test.ts` (tab integration + copy cases)

## Implementation Steps
1. Viết test `shouldShowRegenerateButton` matrix trước (pure, làm spec).
2. Tạo `RegenerateSurfaceButton` + `shouldShowRegenerateButton`.
3. Wire essay tab (empty + legacy + stale), guide + collocations tabs (stale only), disable archived/pending.
4. Copy updates theo Requirements; thread `status` prop nếu thiếu.
5. Component + mutation + tab integration tests.
6. Smoke tay trên dev: 1 published có cache stale/legacy + 1 draft — confirm → spinner → refetch → banner biến mất.
7. `pnpm run typecheck` + web tests green.

## Success Criteria
- [x] Visibility matrix pass 100% (G/C empty+stale; essay empty/stale/legacy; essay disabled khi deps chưa current; archived disabled)
- [x] Confirm dialog trước POST (spend + cascade); double-click chặn bằng pending
- [x] Essay empty sau version bump có nút → regenerate → `validity: current`
- [x] Regen guide/collocations → essay flip stale (cascade) → essay tab hiện nút regenerate
- [x] Essay legacy → regenerate → framework entry (migration)
- [x] Draft state reset sau regeneration; mutation error vẫn invalidate + toast
- [x] `pnpm run typecheck` + affected web tests green, không weakening test cũ

## Risk Assessment
- Disable-logic quá rộng khóa cả tab → chỉ disable action buttons, tab vẫn đọc được.
- Tab vượt 200 dòng sau thêm button → tách empty-state sub-component cho essay (đã dự phòng file list).
- Mock TanStack Query phiền → dùng pattern `admin-question-learning-content.test.ts` hiện có, ưu tiên pure-function tests cho matrix.
