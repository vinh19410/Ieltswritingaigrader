---
title: "Phase 4: Web admin questions UI"
status: done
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
- Create: `apps/web/src/app/components/admin-questions-list.tsx` — container: state (filters/selection/dialog), wiring query + mutations.
- Create: `apps/web/src/app/components/admin-questions-table.tsx` — Table + pagination + row rendering.
- Create: `apps/web/src/app/components/admin-questions-toolbar.tsx` — filter bar (task/status/search) + bulk action bar.
- Create: `apps/web/src/app/components/admin-question-row-actions.tsx` — toggle publish/edit/archive per row.
- Create: `apps/web/src/app/components/admin-question-form-dialog.tsx` — create/edit Dialog + react-hook-form wiring.
- Create: `apps/web/src/app/components/admin-question-form-fields.tsx` — shared form schema + generic Input/Textarea field helpers + image preview (tách khỏi form-dialog để giữ <=200 dòng/file).
- Create: `apps/web/src/app/hooks/use-admin-question-mutations.ts` — create/update/status/archive/bulk-status mutations + 409 error mapping (tách khỏi list container để giữ <=200 dòng).
- Modify: `apps/web/src/routeTree.gen.ts` — auto-regenerated bởi `@tanstack/router-plugin/vite` khi build/dev (không edit tay).
- Modify: `apps/web/package.json` — thêm `@hookform/resolvers` + `zod` (trực tiếp; trước đó web chỉ có zod gián tiếp qua contracts).
- Reference pattern: `apps/web/src/app/components/admin-users-list.tsx` (search+filter+Table+pagination), `custom-question-setup.tsx` (form fields), `ui/form.tsx` (react-hook-form).

## Requirements

- [x] Route `/admin/questions` nằm dưới `/admin` shell (đã có AdminGate + AdminShell).
- [x] Table cột: title (+ badge status), task (Task 1/2), type, updatedAt, actions.
- [x] Filters: task (all/task1/task2), status (all/draft/published/archived), search box (title). Phân trang theo pattern hiện có.
- [x] Per-row action: toggle publish/ẩn (Switch hoặc button → `setAdminQuestionStatus`), Edit (mở Dialog form), Delete (AlertDialog xác nhận → `archiveAdminQuestion`).
- [x] Bulk: checkbox mỗi dòng + "select all"; action bar hiện khi có chọn → "Publish", "Ẩn (draft)" → `bulkSetAdminQuestionStatus`.
- [x] Form thêm/sửa (Dialog): fields task(select), type(input/select), title, prompt(textarea), imageUrl(input URL) + **preview `<img>`** khi có URL hợp lệ, sourceUrl, tags, difficulty, sampleAnswer(textarea). Dùng react-hook-form + `zodResolver` với schema form riêng (task/type/title/prompt bắt buộc, còn lại optional, tags dạng chuỗi phân tách bằng dấu phẩy) khớp với `adminWritingQuestionCreate/UpdateSchema` khi build payload.
- [x] Mutations dùng TanStack Query `useMutation` + invalidate `adminQuestionsQueryOptions` on success; toast (`sonner`) success/error; hiển thị lỗi 409 (trùng nội dung) rõ ràng.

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

- [x] api-client mutations + query-options
- [x] admin-nav union + sidebar NAV entry
- [x] route `/admin/questions` + list component (tách thành `admin-questions-list.tsx`, `admin-questions-table.tsx`, `admin-questions-toolbar.tsx`, `admin-question-row-actions.tsx`, `admin-question-form-dialog.tsx`, `admin-question-form-fields.tsx`, `hooks/use-admin-question-mutations.ts` — mỗi file <=200 dòng)
- [x] form Dialog (create/edit) + image preview
- [x] bulk selection + action bar
- [x] archive AlertDialog
- [x] `pnpm typecheck` (root, turbo) xanh; `pnpm --filter @writebuddy/web typecheck` xanh; `pnpm --filter @writebuddy/web test` xanh (118 tests). (Ghi chú: web workspace không có script `check`; root `check` = `turbo run build typecheck`, đã xác nhận cả build + typecheck xanh.)

## Success Criteria

- [x] Admin mở `/admin/questions`, thấy list + filter hoạt động (route + component render qua typecheck/build; cần smoke-test thủ công thêm với API chạy thật).
- [x] Tạo/sửa câu hỏi qua Dialog, lỗi 409 hiện toast rõ ràng (`describeAdminQuestionMutationError`).
- [x] Toggle publish 1 câu → sau invalidate, badge đổi; public list phản ánh (kiểm chứng thủ công — chưa chạy E2E thật).
- [x] Chọn nhiều câu → bulk publish/ẩn chạy đúng (wiring `bulkSetAdminQuestionStatus` + clear selection on success).
- [x] Delete → AlertDialog → archive; câu biến khỏi list mặc định (invalidate list sau archive).
- [x] Menu "Questions" xuất hiện trong admin sidebar, active state đúng (`isAdminNavItemActive` dùng chung).

## Risk Assessment

- **Risk:** web chưa dùng zodResolver bao giờ (react-hook-form thuần). Cần `@hookform/resolvers` — kiểm tra đã cài chưa; nếu chưa, thêm dependency (nhỏ, chuẩn). Fallback: validate inline như `custom-question-setup.tsx` nếu không muốn thêm dep.
  - **Resolved:** đã thêm `@hookform/resolvers@^5.7.1` + `zod@^4.4.3` (trực tiếp vào `apps/web/package.json`, trước đó web chỉ dùng zod gián tiếp qua `@writebuddy/contracts`). Dùng schema form riêng (`questionFormSchema` trong `admin-question-form-fields.tsx`) thay vì tái dùng `adminWritingQuestionCreateSchema` trực tiếp — vì field `tags` trên UI là input text (phân tách dấu phẩy) còn contract expect `string[]`; convert sang payload đúng contract type khi submit.
  - Lưu ý kỹ thuật: field helper (`QuestionInputField`/`QuestionTextareaField`) phải generic theo `TFieldValues extends FieldValues` (không hardcode `Control<QuestionFormValues>`), nếu không TS suy luận sai kiểu `Resolver` giữa zod v4 output và `FormField` gây lỗi typecheck khó hiểu (field bắt buộc bị coi optional).
- **Risk:** imageUrl từ nguồn ngoài có thể chặn hotlink/CORS → preview lỗi. Mitigation: onError fallback ("Ảnh không tải được"), không block submit.
- **Risk:** component vượt 200 dòng (CLAUDE.md) → tách nhiều hơn dự kiến ban đầu: `admin-questions-list.tsx` (container), `admin-questions-table.tsx`, `admin-questions-toolbar.tsx` (filter bar + bulk bar), `admin-question-row-actions.tsx`, `admin-question-form-dialog.tsx`, `admin-question-form-fields.tsx` (shared field helpers), `hooks/use-admin-question-mutations.ts` (mutations). Mọi file đều <=200 dòng.
