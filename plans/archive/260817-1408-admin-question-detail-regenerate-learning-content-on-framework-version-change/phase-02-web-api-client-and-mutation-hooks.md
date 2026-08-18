---
phase: 2
title: "Tab UI: RegenerateSurfaceButton + confirm dialog + placement + copy"
status: pending
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: Tab UI — RegenerateSurfaceButton + confirm dialog + placement + copy

## Overview
Nút "Tạo lại theo framework hiện tại" trên 3 tab learning content của `/admin/questions/$questionId`, kèm confirm dialog (spend + cascade) và cập nhật copy các state banner/empty.

## Requirements
- Functional:
  - Shared component `RegenerateSurfaceButton` (file riêng, kebab-case): props `{ kind, questionId, disabled, pending, onConfirm }`; render Button + AlertDialog confirm. Copy confirm: cảnh báo tốn token AI (~15–60s, essay có thể ~90s) + với guide/collocations: "Lưu ý: bài mẫu sẽ lệch anchor (stale) — có thể cần tạo lại ở tab Bài mẫu".
  - **Placement (quyết định kongming):**
    - Guide tab (`admin-question-learning-guide-tab.tsx`): hiện khi `validity === 'stale'` — đặt cạnh/cạnh dưới `StaleSurfaceBanner`. KHÔNG hiện ở empty state.
    - Collocations tab (`admin-question-learning-collocations-tab.tsx`): tương tự guide — `validity === 'stale'` only.
    - Essay tab (`admin-question-learning-sample-essay-tab.tsx`): hiện khi `validity === 'stale'` HOẶC `'legacy'` HOẶC empty (`!query.data` → EmptySurfaceAlert). Nút đặt trong footer cạnh "Gắn lại hash"/"Lưu bài mẫu" (stale) và trong/đưới empty alert + banner legacy.
  - `disabled` khi question `archived` (tab đã nhận `status` prop — guide tab có sẵn; essay/collocations tab cần thread prop từ `admin-question-learning-surfaces.tsx:14-51` nếu chưa có).
  - Pending: label "Đang tạo lại... (~15–60s)", disable mọi action còn lại của tab trong lúc pending (tránh PATCH đè lên regeneration song song).
  - Copy updates:
    - Essay empty: copy riêng thay `SURFACE_EMPTY_MESSAGE` chung — "Chưa có bài mẫu ở framework hiện tại (hoặc chưa từng generate). Dùng nút bên dưới để tạo lại theo framework mới." Empty guide/collocations GIỮ copy cũ chỉ đạo plan 196 (không thêm nút).
    - Essay legacy banner: thêm câu "Dùng 'Tạo lại theo framework hiện tại' để migrate sang framework mới."
    - Guide stale banner: bổ sung tùy chọn regenerate cạnh hướng dẫn restamp thủ công hiện có.
  - Sau POST: mutation đã invalidate (Phase 1) → tab tự refetch → banner/nội dung mới; KHÔNG set local state nội dung từ response (để query cache là nguồn duy nhất).
- Non-functional:
  - Không phá `useSurfaceDraft` reset logic — regeneration làm `generatedAt` đổi → draft reset tự nhiên (resetKey `generatedAt`).
  - Component ≤ ~150 dòng, tab files giữ dưới 200 dòng (modularization rule AGENTS.md).

## Architecture
`RegenerateSurfaceButton` (mới) → `useAdminQuestionMutations().regenerate<Kind>Mutation.mutateAsync` → confirm AlertDialog trước khi gọi. Visibility là pure function của `{ validity | empty, status }` — export hàm `shouldShowRegenerateButton(kind, state)` để unit test matrix không cần render.

## Related Code Files
- Create: `apps/web/src/app/components/admin-question-regenerate-surface-button.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-surface-shared.tsx` (essay empty copy tách riêng + export `shouldShowRegenerateButton`)
- Modify: `apps/web/src/app/components/admin-question-learning-guide-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-collocations-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-surfaces.tsx` (thread `status` prop nếu tab thiếu)
- Modify: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (nếu Phase 1 chưa expose đủ)

## Implementation Steps
1. Tạo `RegenerateSurfaceButton` + `shouldShowRegenerateButton` (pure visibility matrix).
2. Wire essay tab: empty + legacy + stale states, footer cạnh re-anchor/save, disable khi archived/pending.
3. Wire guide + collocations tabs: stale only, cạnh banner.
4. Copy updates theo bảng Requirements; thread `status` prop nếu thiếu.
5. Smoke tay trên dev (2 question: 1 published có cache stale/legacy, 1 draft) — flow: confirm → spinner → refetch → banner biến mất.

## Success Criteria
- [ ] Visibility matrix đúng: guide/collocations = stale only; essay = stale/legacy/empty; archived disabled (unit test ở Phase 3 asserted qua `shouldShowRegenerateButton`)
- [ ] Confirm dialog trước POST với copy spend + cascade; double-click bị chặn
- [ ] Essay empty sau version bump có nút → regenerate → `validity: current`
- [ ] Draft state reset sau regeneration (không còn edit cũ đè content mới)
- [ ] `pnpm run typecheck` green

## Risk Assessment
- Disable-logic quá rộng (khóa cả tab khi pending) làm admin khó hủy — chấp nhận trade-off: sync ngắn (15–60s), disable chỉ action buttons, không khóa entire tab.
- Tab component vượt 200 dòng sau thêm button → tách sub-component (empty-state riêng cho essay) — đã dự phòng trong file list.
