---
phase: 2
title: "UI nút section + copy"
status: pending
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: UI nút section + copy

## Overview

Một nút cạnh heading "Nội dung học (cache)". Bỏ 3 nút in-tab. Confirm nói thật 3 AI + wipe draft + published warning. Nút hiện cả khi 3×`current`; archived disabled.

## Requirements

- Functional:
  - Placement: cạnh `<h3>Nội dung học (cache)</h3>` trong `admin-question-learning-surfaces.tsx` (trước `TabsList`). Mọi tab thấy cùng action.
  - Label: **"Tạo lại theo framework hiện tại"** (owner wording). Pending: "Đang tạo 3 nội dung... (bước X/3)" — map G=1, C=2, E=3.
  - Confirm AlertDialog: 3 lần AI, ~45–180s, đừng đóng tab, **mất edit chưa lưu cả 3 tab**. Nếu `status === 'published'`: thêm câu visitor có thể bị AI tạo lại bài mẫu lệch nếu pipeline đứt.
  - Visibility: **luôn hiện** trừ không cần ẩn khi current. Disabled khi `archived` hoặc `generateBusy`.
  - Gỡ `RegenerateSurfaceButton` + `onRegenerate` khỏi 3 tab. Gỡ `depsReady` disable (không còn nút E lẻ).
  - Helper mới `shouldShowLinkedRegenerateButton({ archived })` — **không** reuse `shouldShowRegenerateButton` hide-on-current. Có thể xóa helper cũ nếu hết caller.
  - Empty copy: bỏ "nút bên dưới" / "tạo sau khi G+C current". Trỏ lên nút section.
  - `generateBusy` = mutation all `isPending`. Khóa Save / Re-anchor mọi tab (đã có prop).
- Non-functional:
  - Component nút ≤ ~150 dòng. Tab files không phình.
  - Dialog đóng sau confirm; pending phải cover cả chuỗi (`void onConfirm()` hiện đóng ngay — `regenerate-surface-button.tsx:63-65`).

## Architecture

`AdminQuestionLearningSurfaces` owns the linked hook (`isPending` + `mutateAsync`). Button nhận props — **không** gọi `useAdminQuestionMutations` / hook mới riêng (factory = instance khác → Save không khóa). `generateBusy` = linked `isPending` từ parent.

3 tab chỉ còn GET + editor + Save. `forceMount` giữ draft đến khi `generatedAt` đổi (wipe sau 200 — confirm đã cảnh báo).

## Related Code Files

- Modify: `apps/web/src/app/components/admin-question-learning-surfaces.tsx`
- Modify: `apps/web/src/app/components/admin-question-regenerate-surface-button.tsx` (đổi thành linked button **hoặc** tạo file mới `admin-question-regenerate-linked-learning-content-button.tsx` rồi xóa file cũ nếu hết dùng)
- Modify: `apps/web/src/app/components/admin-question-learning-guide-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-collocations-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx`
- Modify: `apps/web/src/app/components/admin-question-surface-flags.ts`
- Modify: `apps/web/src/app/components/admin-question-learning-surface-shared.tsx` (empty copy)
- Modify: `apps/web/src/app/components/admin-question-surface-flags.test.ts`

## Implementation Steps

1. Helper visibility mới + rewrite test matrix (archived hide/disable; current **show**).
2. Linked button + confirm copy (3 spend, wipe, published).
3. Wire section header; gỡ 3 in-tab generate + `onRegenerate` + essay `depsReady` disable.
4. Sửa empty/stale copy; bỏ toast cũ "Kiểm tra tab Bài mẫu nếu stale" (phase 1 mutation).
5. Stale banner G/C vẫn được — nhưng remedy chính là nút section, không "chỉ Lưu để restamp" như đường duy nhất.

## Success Criteria

- [x] 1 nút section; 0 nút generate trong 3 tab
- [x] 3×`current` + draft/published: nút enabled. Archived: disabled
- [x] Confirm liệt kê 3 surface + wipe draft + published warning
- [x] Pending khóa Save/Re-anchor/nút suốt G→C→E
- [x] Empty copy không bảo "tạo sau khi G+C current"

## Risk Assessment

- User tưởng nút chỉ tạo tab đang mở. Signal: copy confirm không nói 3 tab. Response: title "Tạo lại cả 3 nội dung?".
- Dirty draft mất im lặng. Signal: `useSurfaceDraft` reset theo `generatedAt`. Response: confirm bắt buộc nói wipe.
- Published partial → public lazy lệch. Signal: abort sau G. Response: toast phase 1; không lock public trong scope này.

<!-- Updated: Validation Session 1 + Red Team — parent owns mutation; button props-only -->
