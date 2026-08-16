---
phase: 3
title: "Web: generate buttons + review dialog + badges + publish warning"
status: pending
priority: P1
effort: "1d"
dependencies: [2]
---

# Phase 3: Web admin — generate buttons, review dialog, badges, publish warning

## Overview
Trên `/admin/questions`: row action mới mở **AI review dialog** (3 tab: Hướng dẫn / Collocations / Bài mẫu) với nút generate per-surface + "Tạo tất cả", surface badges trên bảng (✓ / ✗ / stale), publish toggle thêm confirm warning (soft) khi thiếu surface.

## Requirements
- Functional:
  - `api-client.ts`: 6 caller mới — `generateAdminQuestionSurface(id, surface, force)` (POST), `fetchAdminQuestionSurface(id, surface)` (GET); type theo contracts (reuse WritingGuideResponse / CollocationSuggestionsResponse / SampleEssayResponse).
  - Review dialog (component mới `admin-question-ai-review-dialog.tsx`):
    - 3 tab, mỗi tab: render read-only data từ GET review endpoint; trạng thái rỗng = "Chưa có — bấm Tạo" (essay tab hiển thị legacy essay với nhãn "legacy" khi API trả `source: 'legacy'`).
    - Nút generate per-tab ("Tạo" khi chưa có / "Tạo lại" khi đã có → confirm AlertDialog: cảnh báo spend OpenAI + ghi chú cascade "Tạo lại Hướng dẫn/Collocations sẽ làm stale Bài mẫu (phải tạo lại)").
    - **"Tạo tất cả": tuần tự guide → collocations → essay, SKIP essay khi guide hoặc collocations fail** (Finding 8: essay endpoint tự regen deps nội bộ → 1 request 90-120s vượt proxy ~100s; skip giữ mỗi HTTP call single-surface bounded) — hiện thị "Bài mẫu cần Hướng dẫn + Collocations — tạo lại 2 bước trước rồi bấm Tạo Bài mẫu". Tương tự: nút "Tạo" essay khi deps chưa có → FE tự chạy deps tuần tự trước rồi mới essay (mỗi bước 1 request riêng).
    - **Render guide theo `kind` đủ 5 loại** (`writing-question-contracts.ts:149-156` discriminated union — Finding 15): intro (paraphraseHint/thesisHint), conclusion (summary/restate), paraphrasing (chains), generic (title/content), body (topicSentence/ideas) — admin QC cần thấy đủ phần quan trọng nhất (paraphrase hint, thesis, chains).
    - Render collocation groups + items; essay sections (paragraph text). KHÔNG refactor public panels.
  - Row actions (`admin-question-row-actions.tsx`): thêm 1 action mở dialog (icon Sparkles/BookOpen + label "AI Review"). **Hiện diện cho draft + published; với archived: cho đọc review nhưng DISABLE nút generate** (Finding 15 — không spend AI cho câu hỏi đã soft-delete, public không bao giờ serve).
  - Badges (`admin-questions-table.tsx`): cột mới hoặc chips — 3 mini-badge G/C/E từ flags `hasWritingGuide|hasCollocations|hasSampleEssay` (✓ xanh, ✗ xám; predicate đã đồng nhất với public read path ở phase 1 nên ✗ = public sẽ regenerate).
  - Publish warning: Eye toggle trên câu hỏi **draft→published** khi thiếu ≥1 surface → AlertDialog confirm liệt kê surface thiếu + "Người dùng đầu tiên sẽ chờ AI sinh nội dung". Vẫn publish được khi xác nhận. Bulk publish + published→draft KHÔNG thêm warning (giữ nguyên hiện trạng).
  - Mutations hook (`use-admin-question-mutations.ts`): thêm generate mutations, invalidate `["admin","questions"]` + query key review của question. **Invalidate cả khi lỗi** (Finding 14 — precedent `removeWatermarkMutation` `:84-91`: server có thể hoàn thành sau proxy timeout, list stale che mất cập nhật thành công phía server).
- Non-functional:
  - Query options review: key `["admin","question-surface", questionId, surface]`, staleTime ngắn (30s); invalidate ngay sau mutation (thành công lẫn lỗi).
  - Loading: generation chờ dài (đến ~60s) — loading label per-step rõ ràng ("Đang tạo Bài mẫu… ~15-60s"), disable toàn bộ nút generate của cùng surface khi pending (chống double-click, lớp 2 sau dedupe API).

## Architecture
Dialog là chủ thể trung tâm (mở từ row action), tự fetch 3 surface qua query options riêng, mutation generate per-surface. FE tuần tự "Tạo tất cả" thay vì parallel: progress per-step rõ ràng, essay request cuối cùng có deps đã warm (bounding thời gian request cuối). Data flow: api-client → query options/mutations → dialog/badges. Không đụng store Zustand.

## Related Code Files
- Create: `apps/web/src/app/components/admin-question-ai-review-dialog.tsx`
- Modify: `apps/web/src/app/api-client.ts` (6 caller)
- Modify: `apps/web/src/app/server-state-query-options.ts` (3 query option cho review)
- Modify: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (generate mutations)
- Modify: `apps/web/src/app/components/admin-question-row-actions.tsx` (action mở dialog + publish confirm)
- Modify: `apps/web/src/app/components/admin-questions-table.tsx` (badges)
- Modify: `apps/web/src/app/components/admin-questions-list.tsx` (state question đang mở dialog — pattern state chọn hiện có dòng 37-56)

## Implementation Steps
1. api-client callers + query options + types từ contracts.
2. Mutations hook (generate mutation dùng chung 1 caller param surface, phân biệt force; invalidate onSuccess VÀ onError).
3. Review dialog: tabs + read-only renders (guide switch theo 5 `kind`) + per-tab generate + confirm force + "Tạo tất cả" tuần tự skip-essay-khi-dep-fail + auto-warm-deps cho nút Tạo essay.
4. Row action mở dialog (archived: generate disabled); badges trong table.
5. Publish confirm warning (chỉ draft→publish đơn câu hỏi, khi flag thiếu).
6. Test web: helper pure functions — skip-essay logic (dep fail → essay skipped + message), publish warning condition, badge mapping, guide render per-kind (data-driven, không cần mount nếu setup hiện có không cho phép).

## Success Criteria
- [ ] Mở dialog từ row action với draft question: 3 tab hiển thị đúng trạng thái cache; generate lần lượt OK; data render sau generate
- [ ] "Tạo tất cả" tuần tự; guide/collocations fail → essay bị skip kèm message rõ; không có request nào chạy đa surface
- [ ] Force confirm hiển thị cảnh báo spend + cascade trước khi gọi `force=true`
- [ ] Guide render đủ 5 loại section (spot check task 2 guide giàu scaffold: intro/paraphrasing/conclusion không rỗng)
- [ ] Badges phản ánh đúng flags; essay stale (regen guide) hiển thị ✗ sau invalidate; mutation lỗi vẫn invalidate list
- [ ] Publish draft thiếu surface → confirm warning; xác nhận → publish thành công như cũ
- [ ] `pnpm run typecheck` + web tests green

## Risk Assessment
- Reuse type contracts sai chỗ (response surface schemas export từ `@writebuddy/contracts` — check import path pattern hiện tại trong api-client) — signal: typecheck fail, fix import.
- UX chờ 60s không feedback → bị coi là treo — mitigate: loading label per-step ("Đang tạo Bài mẫu… ~15-60s"), button disabled + spinner.
- Publish confirm làm chậm workflow admin với câu hỏi đã đủ surface — chỉ confirm khi thiếu surface (đủ surface thì toggle tức thì như cũ).
