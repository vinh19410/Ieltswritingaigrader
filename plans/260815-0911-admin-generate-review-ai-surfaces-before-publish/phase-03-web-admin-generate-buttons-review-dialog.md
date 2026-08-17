---
phase: 3
title: "Web: surface badges + publish warning (generate on edit page later)"
status: pending
priority: P1
effort: "0.5d"
dependencies: [2]
---

# Phase 3: Web admin — surface badges + publish warning

> Rewrite 2026-08-17 (plan 260817 Phase 4): dedicated edit page `/admin/questions/$questionId` đã ship 3 tab view + structured editors + 3 GET/3 PATCH cached-read (0 AI, `validity`, 404 chỉ absent/unparseable). Review dialog 3 tab **superseded** — không build. Scope phase này còn lại: list badges + publish warning. Nút generate per-surface = **follow-up** gắn lên edit page (empty state được phép có "Tạo" chỉ khi follow-up đó land), không popup.

## Overview
Trên `/admin/questions`: surface badges G/C/E trên bảng (✓ / ✗ từ flags phase 1), publish toggle draft→published thêm confirm warning (soft) khi thiếu surface. Review/edit nội dung: dùng edit page 260817 (pencil).

## Requirements
- Functional:
  - Badges (`admin-questions-table.tsx`): 3 mini-badge G/C/E từ flags `hasWritingGuide|hasCollocations|hasSampleEssay` trên list response (phase 1 predicate đã đồng nhất public read path nên ✗ = public sẽ regenerate).
  - Publish warning: Eye toggle draft→published khi thiếu ≥1 surface → AlertDialog confirm liệt kê surface thiếu + "Người dùng đầu tiên sẽ chờ AI sinh nội dung". Vẫn publish được khi xác nhận. Bulk publish + published→draft KHÔNG thêm warning (giữ nguyên hiện tại).
  - Row actions: **không** thêm action "AI Review" / không mở dialog. Pencil đã trỏ edit page 260817.
  - **Không tạo** `admin-question-ai-review-dialog.tsx`; không "Tạo tất cả"; không caller generate trong phase này.
- Non-functional:
  - Invalidate list sau status mutation **cả khi lỗi** (precedent `removeWatermarkMutation` `:84-91` — server có thể hoàn thành sau proxy timeout).
  - Badge render pure từ flags (không fetch surface per-row — list response đã có flags).

## Generate UI — follow-up (ngoài scope)
Khi generate land: nút per-surface ("Tạo" khi empty / "Tạo lại" khi có, confirm spend + cascade stale essay) gắn vào `AdminQuestionLearningSurfaces` trên edit page 260817. "Tạo tất cả" tuần tự guide → collocations → essay, skip essay khi deps fail (Finding 8 giữ nguyên cho follow-up). Tham khảo editors/empty states 260817 — guide contracts **8 kinds** (T2 `intro/body/conclusion/paraphrasing` + T1 `t1-introduction/t1-overview/t1-body`; generic không có path GET 200).

## Related Code Files
- Modify: `apps/web/src/app/components/admin-questions-table.tsx` (badges)
- Modify: `apps/web/src/app/components/admin-question-row-actions.tsx` (publish confirm khi thiếu surface — chỉ draft→published đơn câu hỏi)
- Modify: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (invalidate onError cho status mutations nếu chưa có — 260817 đã thêm phần lớn)
- Create: none

## Implementation Steps
1. Badges từ flags có sẵn trên list item (mapping G/C/E, tooltip tên surface).
2. Publish confirm warning (chỉ khi flag thiếu).
3. Test web pure helpers: badge mapping, publish warning condition.

## Success Criteria
- [ ] Badges phản ánh đúng flags; essay stale (regen guide) hiển thị ✗ sau invalidate; mutation lỗi vẫn invalidate list
- [ ] Publish draft thiếu surface → confirm warning; xác nhận → publish thành công như cũ
- [ ] Không có dialog review / nút generate nào trong phase này
- [ ] `pnpm --filter @writebuddy/web typecheck` + web tests green

## Risk Assessment
- Flags thiếu trên list response (phase 1 chưa ship) → cook phase 1 trước; signal: typecheck fail.
- Publish confirm làm chậm workflow admin với câu hỏi đã đủ surface — chỉ confirm khi thiếu surface (đủ surface thì toggle tức thì như cũ).
