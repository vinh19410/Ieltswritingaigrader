# Scout: admin writing-questions FE — edit popup → dedicated page + learning content

Ngày: 2026-08-17
Scope: `apps/web` admin questions UI + query/API client. API chỉ để xác nhận gap GET-by-id / surface endpoints (không implement).

## Hiện trạng (1 câu)

Edit câu hỏi = `Dialog` seed từ row list; không có route `/admin/questions/:id`; không có `GET` admin-by-id; không có UI/API admin đọc/sửa 3 AI surface (guide / collocations / sample essay).

---

## Relevant Files

### Routes / shell

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin.tsx` — layout `/admin`: `AdminGate` + `AdminShell`. Mọi page questions inherit gate.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin/questions.tsx` — **leaf** `createFileRoute("/admin/questions")` → `<AdminQuestionsList />`. Không `Outlet`, không `$questionId`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin/users.tsx` — layout pattern: `Outlet` only. Tái dùng khi tách questions.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin/users.index.tsx` — list leaf dưới layout.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/admin/users.$userId.tsx` + `users.$userId.index.tsx` — dedicated detail: `Route.useParams()` → `AdminUserDetail`. Precedent navigate + GET-by-id.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/admin-shell.tsx` — `Outlet` trong `max-w-7xl`. Detail page vừa khung này.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/admin-nav.ts` — `isAdminNavItemActive`: prefix `/admin/questions/` vẫn active. Union `to` không cần path mới.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-sidebar-menu.tsx` — nav `to: "/admin/questions"`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-gate.tsx` — Clerk + `fetchAdminMe`; 401/403 → `/questions`.

### Route generation (chỉ cách gen)

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/vite.config.ts:29` — `tanstackRouter({ target: 'react', autoCodeSplitting: true })`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/router.tsx` — `createRouter({ routeTree })` từ `routeTree.gen.ts`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routeTree.gen.ts` — **auto-generated, không sửa tay**. File-based: `src/routes/**` → import + `fullPath`. Hiện chỉ `/admin/questions` (lines 24, 515–520). File mới `questions.index.tsx` + `questions.$questionId.tsx` (và đổi `questions.tsx` thành layout `Outlet`) sẽ tự thêm `/admin/questions/` và `/admin/questions/$questionId` sau restart Vite. Pattern users: `users.tsx` layout + `users.index.tsx` + `users.$userId*`.

### Edit-from-popup stack

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-questions-list.tsx`
  - State: `dialogOpen`, `editingQuestion` (null = create) — lines 32–33, 80–90.
  - `openEditDialog(question)` seed **object từ list row**, không fetch-by-id.
  - `handleCreate` / `handleUpdate` → mutations + toast + `invalidateList` + đóng dialog (92–114, 205–220).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-form-dialog.tsx`
  - `AdminQuestionFormDialog`, `toFormValues`, `toPayload`, **`toUpdatePayload`** (cleared optional → `null`; `didManualUpload` → `sourceImageUrl: null`).
  - Dialog `max-h-[90vh] sm:max-w-2xl`. Form fields tái dùng được nếu tách body khỏi Dialog.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-form-fields.tsx`
  - `questionFormSchema`, `EMPTY_QUESTION_FORM_VALUES`, `QuestionInputField`, `QuestionTextareaField`, `QuestionImagePreview`, `validateAdminQuestionImageFile`.
  - Fields: task/type/title/prompt/image/sourceUrl/difficulty/tags/**sampleAnswer** (static importer/admin field — **không** phải generated sample essay).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-questions-table.tsx` — `onEdit(question)` per row. Cột: title/status/task/type/attempts/updated. Không surface badges.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-row-actions.tsx` — Pencil `onEdit`, publish Eye, archive confirm. Không Link, không AI review.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-questions-toolbar.tsx` — filter/search/crawl/`onCreateClick` (vẫn hợp dialog hoặc `/new`).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-question-image-upload.test.ts` — test `toUpdatePayload` + image gate.

### Hooks / query / client

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/hooks/use-admin-question-mutations.ts`
  - Key invalidate: `["admin", "questions"]`.
  - `createMutation`, `updateMutation` (caller toast/close), `statusMutation`, `archiveMutation`, `bulkMutation`, `removeWatermarkMutation` (invalidate cả onError), `uploadImageMutation` (không invalidate list).
  - **Không** generate/update learning surface.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/hooks/use-admin-crawl.ts` — poll crawl, invalidate list khi `finishedAt` đổi.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/server-state-query-options.ts`
  - `adminQuestionsQueryOptions(params)` → `["admin", "questions", params]`, stale 30s.
  - **Không** `adminQuestionQueryOptions(id)`.
  - Public (published-only, lazy-gen): `writingQuestionQueryOptions`, `writingGuideQueryOptions` (stale 30m), `collocationSuggestionsQueryOptions` (stale 30m), `sampleEssayQueryOptions` (`enabled: false` — caller bật).
  - Precedent GET-by-id: `adminUserQueryOptions(userId)`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/api-client.ts`
  - Admin questions: `fetchAdminQuestions` (list), `createAdminQuestion` POST, `updateAdminQuestion` PATCH `:id`, `setAdminQuestionStatus`, `bulkSetAdminQuestionStatus`, `archiveAdminQuestion` DELETE, `removeAdminQuestionWatermark`, `uploadAdminQuestionImage`, crawl.
  - **Không** `fetchAdminQuestion(id)`.
  - Public: `fetchWritingQuestion(id)` → `GET /writing-questions/:id` (published). `fetchWritingGuide` / `fetchCollocations` / `fetchSampleEssay` → lazy-gen public, 404 draft.

### Precedent navigate detail

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/admin-users-list.tsx:171-179` — `navigate({ to: "/admin/users/$userId", params: { userId } })`.

### Learning-content UI (public, không dùng được cho draft)

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` — `WritingGuidePanel` + `AIGuide` switch `kind` (intro/body/conclusion/paraphrasing/t1-*/generic). Self-fetch public GET.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-guide-section-primitives.tsx` + `writing-guide-task1-section-views.tsx` — renderer tái dùng nếu admin chỉ **view**.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx` — public GET + fallback static. Self-fetch.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx` — sample essay prefetch/toggle (`sampleEssayQueryOptions`, `enabled` khi sample mode).

### Contracts / API (gap evidence)

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/admin-writing-questions-contracts.ts`
  - `AdminWritingQuestionResponse`: metadata + `sampleAnswer?`. **Không** `writingGuide` / `collocationSuggestions` / `sampleEssayFrameworks` / flags `hasWritingGuide|hasCollocations|hasSampleEssay`.
  - List item = response + `submissionCount`. List đã đủ field form (prompt, sampleAnswer, imageUrl) nên popup không cần GET-by-id.
  - Update schema: task/type/title/prompt/image/source/tags/difficulty/sampleAnswer. **Không** surface fields.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/writing-question-contracts.ts` — `WritingGuideResponse`, `guideSectionSchema` (8 kinds).
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/collocation-contracts.ts` — `CollocationSuggestionsResponse`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/sample-essay-contracts.ts` — `SampleEssayResponse` `{ questionId, sections[{id,content}], generatedAt }`.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.controller.ts:77-82,165` — comment: **không có `@Get(':id')`**. Chỉ list GET `/`, PATCH/DELETE `:id`, POST generate-watermark/upload/crawl.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/admin/admin-writing-questions.service.ts:57-79,510-526` — `AdminWritingQuestionDocument` + `toResponse` không map 3 cache fields.
- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/writing-questions/writing-questions.service.ts:9,70-76` — public GET-by-id filter `status: 'published'`.
- Guide/collocations/sample-essay services: hard-filter `published` (lazy-gen). Draft 404.

### Plan cũ (dialog, chưa ship)

- `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/` — status **todo**. Phase 3 = review **dialog** 3 tab + generate, **read-only**, không edit cache, không dedicated page. API 6 route (3 GET cached-read + 3 POST generate) cũng chưa có.

---

## Patterns to reuse

1. **Dedicated admin page:** `users.tsx` layout `Outlet` + `users.index.tsx` list + `users.$userId.index.tsx` `useParams` + `useQuery(admin*QueryOptions(id))`. List `navigate({ to: ".../$id", params })`. Back `Link` + `ArrowLeft` như `AdminUserDetail`.
2. **Nav prefix:** `isAdminNavItemActive` đã cover `/admin/questions/$id`.
3. **Form logic:** giữ `questionFormSchema`, `toUpdatePayload`, image upload/watermark. Tách body form khỏi `Dialog` (`AdminQuestionForm` + page wrapper); create có thể giữ dialog hoặc `/admin/questions/new`.
4. **Mutations:** `useAdminQuestionMutations` — page await `updateMutation`, toast, `invalidateList`; watermark invalidate onError.
5. **Route gen:** thêm file dưới `src/routes/admin/`; không đụng `routeTree.gen.ts`. Đổi `questions.tsx` leaf → layout giống `users.tsx`, list chuyển `questions.index.tsx`.
6. **Guide render (view-only):** `AIGuide` / section views. Plan cũ cấm refactor public panels vì chúng self-fetch public URL (404 draft). Extract renderer thuần props, hoặc copy read-only.
7. **Query key:** `["admin", "questions"]` list; đề xuất `["admin", "question", id]` detail; surface `["admin", "question-surface", id, kind]` (plan phase 3).

---

## Gaps (missing GET-by-id, no surface UI)

| Gap | Evidence | Impact dedicated page + edit learning content |
|-----|----------|-----------------------------------------------|
| Không `GET /admin/questions/:id` | Controller comment + không handler | Refresh/deep-link page fail. List object chỉ sống khi navigate từ bảng. |
| Không `fetchAdminQuestion` / `adminQuestionQueryOptions` | api-client + query-options | Page không load độc lập. `fetchWritingQuestion` public **404 draft**. |
| List không expose cache flags | contracts + `toResponse` | Không badge G/C/E; page không biết surface có/stale. |
| Không admin GET cached-read 3 surface | Chỉ public lazy-gen published | Draft không xem guide/collocations/essay. Public GET còn **spend AI**. |
| Không admin POST generate / force | Plan 260815 chưa ship | Không "Tạo / Tạo lại" trên page. |
| Không PATCH/PUT edit generated JSON | Update schema chỉ metadata + `sampleAnswer` | **Không có contract để sửa** guide sections / collocation groups / essay paragraphs. Task "editing generated learning content" **block API**. |
| `sampleAnswer` ≠ generated essay | form field vs `sampleEssayFrameworks` / `SampleEssayResponse` | Sửa textarea sampleAnswer không QC bài mẫu AI. |
| Không UI surface trên admin | row-actions chỉ Pencil/Eye/Trash | Phải page/section mới. |
| Public panels không reuse nguyên | self-fetch public | Dùng cho draft = 404 + fallback "hướng dẫn chung" — sai QC. |
| `AdminWritingQuestionDocument` thiếu 3 cache fields | service.ts:57-79 | List/detail mapper không đọc cache dù Mongo có. |

Workaround kém: hydrate page từ React Query list cache (`["admin","questions", params]`) — gãy khi mở URL trực tiếp / đổi filter / item không nằm page hiện tại.

---

## Unresolved Questions

1. Create: giữ popup hay thêm `/admin/questions/new`?
2. Learning content trên page: view-only + generate (plan 260815) hay **edit JSON** (cần API persist mới + validity/version/sourceHash)?
3. Ship `GET /admin/questions/:id` (+ flags) trước FE page, hay tạm dùng list cache?
4. Plan 260815 (dialog review) supersede bởi dedicated page, hay dialog vẫn cho generate nhanh?
5. Archived: read-only form + disable generate (plan Finding 15) — confirm?
6. Edit surface: replace toàn bộ cache object hay patch từng section? Force-regen sau edit thủ công?
7. Guide kinds: plan cũ nói 5; schema hiện **8** (thêm t1-*). Editor phải cover đủ?

---

Status: DONE
Summary: Edit admin đang là Dialog seed từ list row; không route detail, không GET-by-id, không UI/API xem-sửa 3 AI surface. Tái dùng form fields + users `$id` route pattern; dedicated page + edit learning content block cho đến khi có admin GET-by-id và surface read/write endpoints.
Concerns/Blockers: API `GET /admin/questions/:id` và mọi surface generate/review/edit chưa tồn tại; public learning GETs 404 draft và có thể spend; plan 260815 (dialog, read-only) chưa ship và lệch scope "edit on dedicated page".
