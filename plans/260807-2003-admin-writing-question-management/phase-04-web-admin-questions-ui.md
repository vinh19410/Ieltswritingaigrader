---
title: "Phase 4: Web admin questions UI"
status: todo
priority: P1
---

# Phase 4: Web admin questions UI

## Overview

Trang `/admin/questions` trong admin console: table câu hỏi (filter task/status/search + phân trang), badge status, toggle publish từng dòng, **bulk publish/hide** (checkbox + action bar — user chốt có), form thêm/sửa (Dialog), dialog archive (soft-delete). Dùng lại shadcn UI + pattern `admin-users-list.tsx`. Phụ thuộc Phase 2 (contracts) + Phase 3 (API).

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts` — thêm mutations: `fetchAdminQuestions`, `createAdminQuestion`, `updateAdminQuestion`, `setAdminQuestionStatus`, `bulkSetAdminQuestionStatus`, `archiveAdminQuestion` (dùng `getAuthHeaders()` như các `fetchAdmin*` sẵn có, lines ~605-710).
- Modify: `apps/web/src/app/server-state-query-options.ts` — `adminQuestionsQueryOptions(params)` theo pattern hiện có.
- Modify: `apps/web/src/app/admin-nav.ts` — mở rộng union `to` thêm `"/admin/questions"`.
- Modify: `apps/web/src/app/components/admin-sidebar-menu.tsx` — thêm NAV entry `{ to:"/admin/questions", label:"Questions", icon: <lucide>, exact:false }` (vd icon `FileText`/`ListChecks`).
- Create: `apps/web/src/routes/admin/questions.tsx` — route file-based (createFileRoute `/admin/questions`).
- Create: `apps/web/src/app/components/admin-questions-list.tsx` — table + filters + selection + bulk bar (tách nhỏ nếu vượt 200 dòng: `admin-question-form-dialog.tsx`, `admin-question-row-actions.tsx`).
- Reference pattern: `apps/web/src/app/components/admin-users-list.tsx` (search+filter+Table+pagination), `custom-question-setup.tsx` (form fields), `ui/form.tsx` (react-hook-form).

## Requirements

- [ ] Route `/admin/questions` nằm dưới `/admin` shell (đã có AdminGate + AdminShell).
- [ ] Table cột: title (+ badge status), task (Task 1/2), type, updatedAt, actions.
- [ ] Filters: task (all/task1/task2), status (all/draft/published/archived), search box (title). Phân trang theo pattern hiện có.
- [ ] Per-row action: toggle publish/ẩn (Switch hoặc button → `setAdminQuestionStatus`), Edit (mở Dialog form), Delete (AlertDialog xác nhận → `archiveAdminQuestion`).
- [ ] Bulk: checkbox mỗi dòng + "select all"; action bar hiện khi có chọn → "Publish", "Ẩn (draft)" → `bulkSetAdminQuestionStatus`.
- [ ] Form thêm/sửa (Dialog): fields task(select), type(input/select), title, prompt(textarea), imageUrl(input URL) + **preview `<img>`** khi có URL hợp lệ, sourceUrl, tags, difficulty, sampleAnswer(textarea). Dùng react-hook-form + `zodResolver(adminWritingQuestionCreate/UpdateSchema)` từ contracts.
- [ ] Mutations dùng TanStack Query `useMutation` + invalidate `adminQuestionsQueryOptions` on success; toast (`sonner`) success/error; hiển thị lỗi 409 (trùng nội dung) rõ ràng.

## Implementation Steps

1. api-client: viết 6 mutation/fetch functions gọi `/admin/questions*`, parse response bằng contracts types.
2. query-options: `adminQuestionsQueryOptions({task,status,search,page,limit})`.
3. Route + list component: filter state (useState), Table render, pagination.
4. Selection state cho bulk; action bar conditional.
5. Form Dialog: react-hook-form + zodResolver; imageUrl preview (chỉ render `<img>` khi URL parse được, có onError fallback text "ảnh không tải được").
6. Wire mutations + invalidation + toasts.
7. Nav: cập nhật `admin-nav.ts` union + `admin-sidebar-menu.tsx` NAV; verify active state qua `isAdminNavItemActive`.
8. Regenerate route tree nếu cần (TanStack Router file-based gen).

## Todo

- [ ] api-client mutations + query-options
- [ ] admin-nav union + sidebar NAV entry
- [ ] route `/admin/questions` + list component (+ tách form/row nếu >200 dòng)
- [ ] form Dialog (create/edit) + image preview
- [ ] bulk selection + action bar
- [ ] archive AlertDialog
- [ ] `pnpm typecheck` + `pnpm --filter @writebuddy/web check` xanh

## Success Criteria

- [ ] Admin mở `/admin/questions`, thấy list + filter hoạt động.
- [ ] Tạo/sửa câu hỏi qua Dialog, lỗi 409 hiện toast rõ ràng.
- [ ] Toggle publish 1 câu → sau invalidate, badge đổi; public list phản ánh (kiểm chứng thủ công).
- [ ] Chọn nhiều câu → bulk publish/ẩn chạy đúng.
- [ ] Delete → AlertDialog → archive; câu biến khỏi list mặc định.
- [ ] Menu "Questions" xuất hiện trong admin sidebar, active state đúng.

## Risk Assessment

- **Risk:** web chưa dùng zodResolver bao giờ (react-hook-form thuần). Cần `@hookform/resolvers` — kiểm tra đã cài chưa; nếu chưa, thêm dependency (nhỏ, chuẩn). Fallback: validate inline như `custom-question-setup.tsx` nếu không muốn thêm dep.
- **Risk:** imageUrl từ nguồn ngoài có thể chặn hotlink/CORS → preview lỗi. Mitigation: onError fallback, không block submit.
- **Risk:** component vượt 200 dòng (CLAUDE.md) → tách `admin-question-form-dialog.tsx` + `admin-question-row-actions.tsx` từ đầu.
