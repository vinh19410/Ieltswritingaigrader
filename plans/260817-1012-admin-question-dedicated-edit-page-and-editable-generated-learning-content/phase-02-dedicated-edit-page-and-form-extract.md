---
title: "Phase 2: Dedicated edit page and form extract"
status: todo
phase: 2
priority: P1
effort: 0.5d
dependencies: [1]
---

# Phase 2: Dedicated edit page and form extract

## Overview

Tách `/admin/questions` theo pattern users: layout `Outlet` + index list + `$questionId` edit page. Extract `AdminQuestionForm` khỏi Dialog. Pencil → navigate. Create Dialog **giữ**. Save metadata **stay**. Create success → `/admin/questions/$id`. Invalidate `["admin","question",id]` **và** list prefix `["admin","questions"]`.

Context: [scout-admin-web](./reports/scout-admin-web.md), [researcher-01](./reports/researcher-01-admin-question-edit-ux.md). Precedent: `routes/admin/users.tsx:1-8`, `users.index.tsx:1-10`, `users.$userId.index.tsx:8-10`.

**Không** làm surface tabs (Phase 3). **Không** generate.

## Requirements

**Functional**

- File routes (TanStack plugin; **cấm** sửa tay `routeTree.gen.ts` — `vite.config.ts:29`, `docs/code-standards.md`):
  - `questions.tsx` → layout `<Outlet />` (copy `users.tsx`)
  - `questions.index.tsx` → `createFileRoute("/admin/questions/")` → `AdminQuestionsList`
  - `questions.$questionId.tsx` → `createFileRoute("/admin/questions/$questionId")` → `Route.useParams().questionId` → `AdminQuestionEditPage`
- Pencil: `<Link to="/admin/questions/$questionId" params={{ questionId }}>` (open-in-new-tab). Drop `onEdit` seed dialog.
- Create: toolbar `onCreateClick` vẫn mở Dialog. Dialog **create-only** (xóa branch `editingQuestion` truthy — `admin-question-form-dialog.tsx:245-250,86-90`).
- Edit page: `useQuery(adminQuestionQueryOptions(id))` → `GET /admin/questions/:id`. Loading/error copy giống `admin-user-detail.tsx:41-48`. 404/invalid id = page error, **không** crash.
- Save metadata: `updateMutation` + toast "Đã lưu thay đổi." + invalidate list **và** `["admin","question",id]` **và mọi** `["admin","question-surface",id,*]`. **Không** `navigate` list (locked #5).
- Nếu `PATCH :id` đổi `task|type|prompt|imageUrl` **và** `status==='published'`: toast/banner spend giống surface (`cascade.publicWillLazyRegenerate` từ `update()` hoặc FE coi 4 field dirty). Đổi `task`: confirm — cache guide T1/T2 sẽ 404 parse (empty tab, orphan cache đến 260815 generate).
- Create success: `const created = await createMutation.mutateAsync(...)` → toast → `invalidateList` → close dialog → `navigate({ to: "/admin/questions/$questionId", params: { questionId: created.id } })`.
- Status badge read-only trên page. Publish/archive **ở lại list** (`admin-question-row-actions.tsx:40-62`).
- Giữ `toUpdatePayload` + `didManualUpload` → `sourceImageUrl: null` (`admin-question-form-dialog.tsx:85-100`; test `admin-question-image-upload.test.ts:49-65`).
- `sampleAnswer` vẫn field metadata. Helper text: "Câu trả lời importer/admin — không phải bài mẫu AI."

**Non-functional**

- Zero `loader:` trên route (repo không dùng — `users.$userId.index.tsx:8-10`). Query trong feature component.
- Nav: `isAdminNavItemActive` prefix đã cover (`admin-nav.ts:12-15`). Thêm test `/admin/questions/abc` tại `apps/web/test/admin-nav-active.test.ts` (hiện chỉ users `:33-38`).
- Query key singular `["admin","question",id]` — **không** overlap prefix `["admin","questions"]` (TanStack prefix match).
- Upload mutation vẫn **không** invalidate (R2 only — `use-admin-question-mutations.ts:94-100`).
- Watermark **và** `statusMutation` / `archiveMutation` / `bulkMutation`: invalidate list + detail + **mọi surface keys** của id chạm (list Eye publish khi edit page mở → hint published/badge không được stale 30s). `onError` cũng invalidate (precedent watermark `:84-91`).
- Optional: Back khi `formState.isDirty` → `window.confirm`. Không `beforeunload`. Không Zustand (code-standards: Zustand = writing-flow).
- List `page/task/status/search` = `useState` (`admin-questions-list.tsx:26-30`) — reset khi navigate = accept (users cùng pattern).

## Architecture

```
/admin (AdminGate + AdminShell Outlet)
  /admin/questions          questions.tsx  → <Outlet />
    index                   questions.index.tsx → AdminQuestionsList + create Dialog
    $questionId             questions.$questionId.tsx → AdminQuestionEditPage
                              useQuery GET :id
                              AdminQuestionForm mode=edit
```

Data: `fetchAdminQuestion` clone `fetchAdminUser` (`api-client.ts:670-679`) → `GET ${API_BASE_URL}/admin/questions/${id}`.

Form extract: `toFormValues` / `toPayload` / `toUpdatePayload` + RHF + image/watermark handlers → `admin-question-form.tsx`. Dialog = chrome + footer "Tạo câu hỏi". Page = back link + title + badge + form footer "Lưu thay đổi".

## Related Code Files

**Create**

- `apps/web/src/routes/admin/questions.index.tsx`
- `apps/web/src/routes/admin/questions.$questionId.tsx`
- `apps/web/src/app/components/admin-question-form.tsx`
- `apps/web/src/app/components/admin-question-edit-page.tsx`

**Modify**

- `apps/web/src/routes/admin/questions.tsx` — **phải** `<Outlet />`. Quên = child không render
- `apps/web/src/app/components/admin-question-form-dialog.tsx` — create-only wrapper; xóa `editingQuestion` / `onUpdate`
- `apps/web/src/app/components/admin-questions-list.tsx` — drop `editingQuestion`/`openEditDialog`/`handleUpdate`; `handleCreate` navigate `$id`; `useNavigate`
- `apps/web/src/app/components/admin-questions-table.tsx:120-124` — drop `onEdit` prop nếu pencil tự `Link`
- `apps/web/src/app/components/admin-question-row-actions.tsx:50-51` — `Link` + Pencil
- `apps/web/src/app/hooks/use-admin-question-mutations.ts:43` — export `invalidateQuestion(id)` = list prefix + `["admin","question",id]`. Watermark onSuccess/onError gọi cả hai. Create/update caller vẫn tự invalidate (giữ await/toast)
- `apps/web/src/app/api-client.ts` — `fetchAdminQuestion(id)`
- `apps/web/src/app/server-state-query-options.ts` — `adminQuestionQueryOptions(id)` cạnh `adminUserQueryOptions` (`:162-168`)
- `apps/web/test/admin-nav-active.test.ts` — questions prefix cases
- `apps/web/src/app/components/admin-question-image-upload.test.ts` — import `toUpdatePayload` từ form mới nếu move export

**Reuse as-is:** `admin-question-form-fields.tsx`, toolbar, `admin-nav.ts`, `admin-shell.tsx`, `admin-gate.tsx`.

**Delete:** none (dialog file giữ, mỏng hơn).

**Do not:** `/admin/questions/new`; edit `routeTree.gen.ts`; surface fetch; generate UI.

## Implementation Steps

1. **API client + query**
   - `fetchAdminQuestion`: `authFetch` + `ApiHttpError` giống `fetchAdminUser` (`api-client.ts:670-679`).
   - `adminQuestionQueryOptions(id)`: key `["admin","question", id]`, `staleTime: 30_000`, `retry: false`.

2. **Routes**
   - `questions.tsx`: copy `users.tsx` (`Outlet` only).
   - `questions.index.tsx`: copy `users.index.tsx` pattern, render `AdminQuestionsList`.
   - `questions.$questionId.tsx`: thin — `const { questionId } = Route.useParams(); return <AdminQuestionEditPage questionId={questionId} />`.
   - Restart Vite để gen tree. Smoke: `/admin/questions` list vẫn ra; `/admin/questions/<validId>` không blank.

3. **Extract `AdminQuestionForm`**
   - Move `toFormValues`, `toPayload`, `export toUpdatePayload`, RHF, task/type reset, upload, watermark, copy, preview từ dialog (`admin-question-form-dialog.tsx:34-239,253-361`).
   - Props: `mode: "create" | "edit"`, `question?: AdminWritingQuestionResponse`, `questionId?: string`, submit/upload/watermark callbacks, `isSubmitting`, `submitError`.
   - Edit: `form.reset(toFormValues(question))` khi `question.id` đổi.
   - Footer slot hoặc prop `submitLabel` / `onCancel`.
   - Dialog: `<DialogTitle>Thêm câu hỏi</DialogTitle>` + `<AdminQuestionForm mode="create" />` + Hủy đóng dialog.
   - Giữ test `toUpdatePayload` (re-export path).

4. **`AdminQuestionEditPage`**
   - Back: `<Link to="/admin/questions">` + `ArrowLeft` (`admin-user-detail.tsx:34-38`). Confirm nếu dirty.
   - Title: `question.title` hoặc "Sửa câu hỏi". `<Badge>` status.
   - `useQuery(adminQuestionQueryOptions(questionId))`.
   - Mount `AdminQuestionForm mode="edit"`.
   - `handleUpdate`: `updateMutation.mutateAsync` → toast → `invalidateQuestion(id)` → **stay**.
   - Watermark: `removeWatermarkMutation.mutateAsync` → `setValue(imageUrl)` + cache-bust như dialog `:192-207`.
   - Preview: cho phép `max-h` lớn hơn page (prop trên `QuestionImagePreview` nếu cần — `fields.tsx` preview `max-h-48`).

5. **List + row actions**
   - Xóa `editingQuestion` state (`list.tsx:33,86-90,104-114,205-220`).
   - Dialog props create-only.
   - `handleCreate`: navigate `$id` sau success.
   - `AdminQuestionRowActions`: replace edit `Button onClick` bằng `Link` (style ghost icon). Remove `onEdit` từ table/list types.

6. **Invalidation**
   ```ts
   const invalidateList = () => queryClient.invalidateQueries({ queryKey: ["admin", "questions"] });
   const invalidateQuestion = (id: string) =>
     Promise.all([
       invalidateList(),
       queryClient.invalidateQueries({ queryKey: ["admin", "question", id] }),
     ]);
   ```
   Watermark onSuccess **và** onError: `invalidateQuestion(id)`.

7. **Nav test** — add `questions = { to: "/admin/questions", exact: false }`; assert `/admin/questions`, `/admin/questions/abc` true; `/admin/questionsx` false.

8. **Verify:** `pnpm --filter @writebuddy/contracts build` rồi `pnpm --filter @writebuddy/web typecheck`. `pnpm --filter @writebuddy/web test` (image upload + nav).

## Todo

- [x] `fetchAdminQuestion` + `adminQuestionQueryOptions`
- [x] Route split Outlet / index / `$questionId` (không sửa `routeTree.gen.ts`)
- [x] Extract `AdminQuestionForm`; dialog create-only
- [x] `AdminQuestionEditPage` GET :id, stay on save
- [x] Pencil `Link`; create → navigate `$id`
- [x] Invalidate list + detail; watermark onError
- [x] Nav prefix test + image payload test
- [x] typecheck + web test

## Success Criteria

- [x] `/admin/questions` list + create Dialog hoạt động
- [x] Pencil / URL trực tiếp mở edit; refresh không mất form (GET :id)
- [x] Create → URL `$id`; Save metadata không đổi URL
- [x] Quên `Outlet` không xảy ra (list + detail cùng tree)
- [x] `toUpdatePayload` test green; watermark vẫn disable sau manual upload đến khi Save
- [x] `["admin","question",id]` invalidate độc lập list prefix
- [x] typecheck green

## Risk Assessment

| Risk | L×I | Signal | Response |
|------|-----|--------|----------|
| Quên `<Outlet />` trên `questions.tsx` | M×H | Detail blank, list OK | Copy `users.tsx` 1:1; smoke both paths |
| Fork watermark/`didManualUpload` | M×H | Upload rồi remove-watermark ghi đè YouPass | One form component; keep existing test |
| Invalidate chỉ `["admin","questions"]` | M×M | Edit page stale sau Save/watermark | Always pair singular key |
| `routeTree.gen.ts` stale | L×M | 404 unknown route | Restart Vite; never hand-edit |
| Mất filter list khi vào edit | L×L (accept) | page reset | Không URL-search phase này |
| Dirty leave sidebar | M×L | Mất edit | `confirm` on Back only |

## Security Considerations

- Page sau `AdminGate` (`routes/admin.tsx:6-17`) + API `AdminGuard`. Unsigned → `/sign-in` (`admin-gate.tsx:21-24`); 401/403 → `/questions` (`:29-30`).
- Không gọi public `GET /writing-questions/:id` (published-only, thiếu `sampleAnswer`/`status` — `writing-questions.service.ts:70-76`).
- `questionId` chỉ path param; invalid → API 404 → error text, không XSS (title từ JSON text).

## Next Steps

Phase 3 gắn 3 tab surface lên `AdminQuestionEditPage` (cùng file — **sau** Phase 2 merge). Không parallel edit page file.
