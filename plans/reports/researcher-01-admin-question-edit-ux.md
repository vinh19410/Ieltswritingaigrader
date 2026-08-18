# Research: Admin question edit UX — dialog → dedicated page

**Date:** 2026-08-17  
**Role:** Technical Analyst / researcher  
**Scope:** how `/admin/questions` edits today; how `/admin/questions/$questionId` should integrate  
**Method:** read specified web files + API controller/service/contracts + official TanStack Router + TanStack Query invalidation + existing admin user-detail pattern + original admin-questions plan  
**Not covered:** visual mock; E2E coverage (none exists for this dialog); whether to persist list filters in URL (recommend yes, not required for first cut)

---

## Ranked recommendation

| Rank | Option | When |
|---|---|---|
| **1 — ship** | **Edit = dedicated page `/admin/questions/$questionId`. Create stays Dialog.** Add `GET /admin/questions/:id`. Extract shared form. | Default. Solves refresh/deep-link/cramped dialog. Matches users detail. |
| 2 | Keep create+edit Dialog (status quo) | Only if team refuses API `GET :id` this cycle |
| 3 | Create + edit both pages | Extra nav for a short empty form. Create has no id, no watermark, no deep-link value |

**Do not:** seed edit page from list-row router state / history state only. Refresh dies.  
**Do not:** reuse public `GET /writing-questions/:id`. Published-only, no `sampleAnswer`/`status`/`difficulty`.

---

## 1. Current edit flow (popup)

### Trigger

1. Toolbar **Add question** → `openCreateDialog()` sets `editingQuestion = null`, opens dialog.  
   Evidence: `admin-questions-toolbar.tsx:98-101`, `admin-questions-list.tsx:80-84`.
2. Row **Pencil / title=Sửa** → `onEdit(question)` → `openEditDialog(question)` sets the **list row object**, opens same dialog.  
   Evidence: `admin-question-row-actions.tsx:50-51`, `admin-questions-table.tsx:120-124`, `admin-questions-list.tsx:86-90,194`.

No route change. List stays mounted. Filters/page/selection survive.

### Data source: list row, **no GET :id**

- List query: `adminQuestionsQueryOptions({ page, limit:20, task, status, search })` → `GET /admin/questions?...`.  
  Evidence: `admin-questions-list.tsx:37-45`, `server-state-query-options.ts:189-195`, `api-client.ts:718-736`.
- Edit form is `form.reset(toFormValues(editingQuestion))` when `open`/`editingQuestion` change.  
  Evidence: `admin-question-form-dialog.tsx:34-61,147-159`.
- `editingQuestion` type = `AdminWritingQuestionResponse`. List item is that schema **plus** `submissionCount`. List maps full `toResponse(doc)` (prompt, sampleAnswer, imageUrl…).  
  Evidence: `admin-writing-questions-contracts.ts:56-59`, `admin-writing-questions.service.ts:167-170,510-527`.
- **No web client `fetchAdminQuestion(id)`.** Grep: only `fetchAdminQuestions` list.  
  Evidence: `api-client.ts:712-736`.
- **No API `GET /admin/questions/:id`.** Controller comment is explicit.  
  Evidence: `admin-writing-questions.controller.ts:77-82`. Writes exist: `PATCH :id`, `PATCH :id/status`, `DELETE :id`, `POST :id/remove-watermark`.
- Public `GET /writing-questions/:id` filters `status: published` and projects without sample/status/difficulty. Unusable for draft/archived admin edit.  
  Evidence: `writing-questions.service.ts:70-76`, `writing-questions.controller.ts:38-45`.

StaleTime list = 30s (`server-state-query-options.ts:194`). Edit can open a 30s-stale row. Dialog never re-fetches that id.

### Create vs edit (same Dialog)

| | Create (`editingQuestion == null`) | Edit |
|---|---|---|
| Title | "Thêm câu hỏi" | "Sửa câu hỏi" |
| Copy | new = draft | "giữ trạng thái hiện tại" |
| Submit | `onCreate(toPayload)` → `POST /admin/questions` | `onUpdate(id, toUpdatePayload)` → `PATCH /admin/questions/:id` |
| Optional empty fields | omit (`undefined`) | send `null` so server `$unset` |
| After manual upload | n/a | Save also `{ sourceImageUrl: null }` |
| Watermark button | hidden (no `questionId`) | shown |
| Upload R2 key | `writing-questions/manual/tmp-{uuid}.{ext}` | reuse R2 key or `manual/{id}.{ext}` |

Evidence: dialog `245-250,184-190,85-101`; fields `166-167,246-257`; service upload key `395-401,457-464`; create status draft `210`.

`toUpdatePayload` is tested: omit `sourceImageUrl` unless `didManualUpload`.  
Evidence: `admin-question-image-upload.test.ts:49-65`.

### Image + watermark

- **No Image URL text field.** Schema still holds `imageUrl`; UI = preview + copy + upload.  
  Evidence: `admin-question-form-dialog.tsx:309-330`; test asserts no Image URL label (`admin-question-image-upload.test.ts:69-75`).
- Upload: client mime/size gate (png/jpeg/webp, 10MB) → `POST /admin/questions/upload-image` multipart. **R2 only, no Mongo.** Caller sets form `imageUrl`.  
  Evidence: `admin-question-form-fields.tsx:53-68`; `api-client.ts:833-858`; mutations `94-100` (no list invalidate).
- Edit + successful upload → `didManualUpload=true` → watermark disabled until Save (else remove-watermark re-downloads old YouPass `sourceImageUrl` and overwrites new R2).  
  Evidence: dialog `139-140,234,319-324`; contract comment `100-103`.
- Watermark: `POST /admin/questions/:id/remove-watermark`, up to ~3–4 min. Success toast + **invalidate list even on error** (proxy timeout vs server finished). Form `setValue(imageUrl)` + cache-bust `?v=`.  
  Evidence: mutations `23-33,76-91`; dialog `192-207`; service `292-303`.
- `sourceImageUrl` is **not** in `AdminWritingQuestionResponse`. UI cannot know if a YouPass source exists.  
  Evidence: contracts `30-45`; `toResponse` `510-527`.

### Submit / cache

- Create/update: caller awaits, toast, `invalidateList()`, close dialog. Mutations themselves do **not** toast/invalidate (so dialog can stay open on error).  
  Evidence: list `92-114`; hook `35-48`.
- `invalidateList` = `invalidateQueries({ queryKey: ["admin", "questions"] })` — prefix match, all list pages.  
  Evidence: hook `43`; [TanStack Query invalidation](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation).
- No dirty-leave guard. Overlay/Hủy discards. Repo has `beforeunload` only in exam proctor.  
  Evidence: dialog `349-356`; grep `isDirty`/`useBlocker` unused in admin.

### Why dialog hurts

- Chrome: `max-h-[90vh] overflow-y-auto sm:max-w-2xl` + preview `max-h-48`. Prompt + sample + image scroll in a box.  
  Evidence: dialog `243`; fields `207`.
- Refresh / open-in-new-tab / share link = impossible (no URL).
- Watermark 3–4 min inside modal is hostile.

Original design **chose** Dialog on purpose.  
Evidence: `plans/260807-2003-admin-writing-question-management/phase-04-web-admin-questions-ui.md:11,24,36`; `docs/system-architecture.md:214-215`.

---

## 2. TanStack Router file-route pattern (admin detail)

**Stack facts (high credibility):**

- File routes in `apps/web/src/routes/`; `routeTree.gen.ts` generated. Do not edit gen by hand.  
  Evidence: `docs/code-standards.md:34`; `vite.config.ts:29` `tanstackRouter({ target: 'react', autoCodeSplitting: true })`; `router.tsx:1-10` only `createRouter({ routeTree })`.
- **Zero `loader:` in `apps/web/src/routes`.** Detail pages use `Route.useParams()` + `useQuery` in a feature component. Do not introduce loaders (no router context QueryClient).  
  Evidence: `main.tsx:52-54`; `users.$userId.index.tsx:8-10`; `admin-user-detail.tsx:28`.
- Parent `/admin` = `AdminGate` + `AdminShell` + `<Outlet />`. Child pages inherit auth + sidebar.  
  Evidence: `routes/admin.tsx:6-17`; `admin-shell.tsx:9-27`.

**Users = the template to copy (already live):**

| File | Route id | Role |
|---|---|---|
| `routes/admin/users.tsx` | `/admin/users` | layout: `<Outlet />` only (`users.tsx:1-8`) |
| `routes/admin/users.index.tsx` | `/admin/users/` | list |
| `routes/admin/users.$userId.tsx` | `/admin/users/$userId` | nested layout: `<Outlet />` |
| `routes/admin/users.$userId.index.tsx` | `/admin/users/$userId/` | `useParams()` → `AdminUserDetail` |
| `routes/admin/users.$userId.submissions.$submissionId.tsx` | deeper leaf | `useSuspenseQuery` + view |

List → detail: `navigate({ to: "/admin/users/$userId", params })` + `<Link>`. Back: `<Link to="/admin/users">`.  
Evidence: `admin-users-list.tsx:171-184`; `admin-user-detail.tsx:34-38`.

Official TanStack: adding `posts.$postId` makes `posts.tsx` a **layout**. Index is `posts.index.tsx` (`createFileRoute('/posts/')`). Layout **must** render `<Outlet />` or the child never shows.  
Sources: [File-based routing](https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing); [Routing concepts — Index / Layout / Dynamic](https://tanstack.com/router/latest/docs/framework/react/routing/routing-concepts).

**Today `questions.tsx` is a leaf** (`createFileRoute("/admin/questions")` renders `AdminQuestionsList`, no Outlet).  
Evidence: `routes/admin/questions.tsx:1-10`; `routeTree.gen.ts:515-520`.

**Required split:**

```
routes/admin/questions.tsx              → layout <Outlet />   (like users.tsx)
routes/admin/questions.index.tsx        → AdminQuestionsList  (like users.index.tsx)
routes/admin/questions.$questionId.tsx  → edit page           (like users.$userId.index — no extra nested layout unless more children)
```

`questions_.$questionId.tsx` (trailing `_` un-nests) works but **breaks consistency** with users. Rank lower.

**Nav:** `exact: false` on Questions already prefix-matches `/admin/questions/$id`. Union `to` stays `"/admin/questions"`. No nav type change.  
Evidence: `admin-nav.ts:2,12-15`; `admin-sidebar-menu.tsx:28`. Users prefix tested (`admin-nav-active.test.ts:33-38`); **questions prefix not tested** — add `/admin/questions/abc`.

**Params:** `Route.useParams().questionId`. Invalid ObjectId → API 404 (`requireObjectId`, service `481-483`). Page must render not-found.

---

## 3. Files: reuse vs extract vs create vs modify

### Reuse as-is

| File | Why |
|---|---|
| `admin-question-form-fields.tsx` | schema, `EMPTY_*`, `QuestionInputField`/`Textarea`, `QuestionImagePreview`, mime/size gate |
| `admin-questions-toolbar.tsx` | filters + **Add question** stays dialog trigger |
| `admin-questions-table.tsx` | keep; only change `onEdit` wiring |
| `admin-question-row-actions.tsx` | keep; pencil → `Link`/`navigate` |
| `use-admin-question-mutations.ts` | create/update/upload/watermark already exist |
| `admin-nav.ts`, `admin-sidebar-menu.tsx`, `admin-shell.tsx` | prefix active + `max-w-7xl` page width |
| `router.tsx` | gen tree |
| contracts create/update/response | no new fields required for v1 |
| `toUpdatePayload` + upload/watermark invariants | must keep `didManualUpload` → `sourceImageUrl: null` |

### Extract (must — dialog is 367 lines, already over 200-line rule)

| From | To | What |
|---|---|---|
| `admin-question-form-dialog.tsx` | **`admin-question-form.tsx`** (new) | `toFormValues`, `toPayload`, `toUpdatePayload`, RHF form, task/type reset, upload/watermark/copy handlers, image preview wiring |
| same | keep **dialog as thin create wrapper** | Dialog chrome + footer "Tạo câu hỏi" only |

Page and dialog both mount `AdminQuestionForm`. Do not fork watermark/upload logic.

### Create

| File | Role |
|---|---|
| `apps/web/src/routes/admin/questions.index.tsx` | list route `createFileRoute("/admin/questions/")` |
| `apps/web/src/routes/admin/questions.$questionId.tsx` | `useParams()` → edit view. Thin, like `users.$userId.index.tsx` |
| `apps/web/src/app/components/admin-question-edit-page.tsx` | back link, `useQuery(adminQuestionQueryOptions(id))`, loading/error/404, mount form in edit mode, status badge read-only |
| `apps/web/src/app/components/admin-question-form.tsx` | extracted shared form |
| API `GET :id` on `admin-writing-questions.controller.ts` + `service.getById` | reuse `toResponse` + `requireObjectId` + `NotFoundException` |
| `api-client.ts` `fetchAdminQuestion(id)` | clone `fetchAdminUser` (`670-679`) |
| `server-state-query-options.ts` `adminQuestionQueryOptions(id)` | key `["admin", "question", id]` (singular, like `["admin", "user", userId]` at `:162-168`) |

`GET :id` **after** literal `GET()` list and `GET('crawl-status')` so `:id` cannot swallow `crawl-status`. Add handler name to `admin-writing-questions.controller.guard-wiring.test.ts` `HANDLER_NAMES`.

### Modify

| File | Change |
|---|---|
| `routes/admin/questions.tsx` | become `<Outlet />` layout. If forgotten, `$questionId` never renders |
| `admin-questions-list.tsx` | drop `editingQuestion` for edit; `onEdit` → `navigate({ to: "/admin/questions/$questionId", params: { questionId } })`. Keep dialog **create-only** |
| `admin-question-form-dialog.tsx` | delete edit branch (`editingQuestion` truthy path) after extract |
| `admin-question-row-actions.tsx` | prefer `<Link>` (open-in-new-tab / copy URL) |
| `use-admin-question-mutations.ts` | after update/watermark also `invalidateQueries({ queryKey: ["admin", "question", id] })` **or** `setQueryData`. Prefix `["admin", "questions"]` does **not** hit singular `["admin", "question"]` |
| `admin-nav-active.test.ts` | questions prefix cases |
| `docs/system-architecture.md:214-215` | when implementing: document GET :id + edit route (docs impact: minor) |

`routeTree.gen.ts` = plugin only.

### Do not create

- `/admin/questions/new` (create stays dialog)
- Zustand for form (code-standards: Zustand = writing-flow only)
- Public-API reuse
- Route `loader` / suspense (no existing admin pattern except submission detail)

---

## 4. CREATE stays a dialog — yes

**Keep create in Dialog. Rank 1.**

Reasons:

1. Create has no id → no watermark, no deep-link, no refresh-restore of a server entity.
2. Upload create-mode already uses disposable `tmp-{uuid}` key (`service.ts:464`). Page vs dialog does not change that.
3. Form is one card; dialog width enough when there is no existing image/sample to review.
4. List stays mounted (filters/page/selection). Dedicated create page would reset list state the same way edit will.
5. Matches original plan + current toolbar CTA (`onCreateClick`).
6. YAGNI: second empty-form route + back-nav for a 30-second task.

If create later grows (AI generate-before-publish, `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish`), **then** promote create to a page. Not now.

---

## 5. Trade-off matrix

| Dimension | Dialog both (now) | **Edit page + create dialog (rec)** | Both pages |
|---|---|---|---|
| Refresh / deep-link / share | Fail | OK **if GET :id** | OK if GET :id |
| List filter/page state | Kept (mounted) | Lost on navigate unless URL search | Same loss |
| Space / watermark 3–4 min | Bad (`90vh` / `max-w-2xl`) | Good (`AdminShell` `max-w-7xl`) | Good |
| Complexity | Lowest | Medium: route split + GET :id + form extract | Highest |
| Maintenance | 1 form, 1 surface | 1 form, 2 chrome (dialog + page) | 2 pages, easy to fork |
| Cost | 0 | 1 cheap GET; no new deps | same GET |
| Arch fit | Plan 260807 | Copies users `$userId` | Extra vs users (users has no "new") |
| Unsaved leave | Overlay only | Sidebar/back easy to lose work | Same |
| Perf | 0 extra request | +1 GET on open (list row already had fields) | +1 GET |

---

## 6. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **No GET :id** → refresh/deep-link 404 or empty | **Blocker** | Add admin GET. Do not cache-only from list. Optional: `initialData` from any `["admin","questions"]` cache for instant paint, still fetch |
| **Forget Outlet** on `questions.tsx` | High | Copy `users.tsx` exactly |
| **List state reset** (page/task/status/search are `useState`, not URL) | Med | Accept (users list same). Companion: `validateSearch` on index. Do not Zustand |
| **Unsaved changes** | Med (new: sidebar click) | `form.formState.isDirty` + confirm on Back/nav. Optional `beforeunload`. Dialog also has no guard today |
| **Invalidation split** | Med | Update/watermark must invalidate **list prefix + detail key**. Upload still no DB invalidate. After Save, list must show new title/image |
| **`didManualUpload` / `sourceImageUrl: null`** | High if forked | Extract one form. Keep test `admin-question-image-upload.test.ts` |
| **GET `:id` swallows `crawl-status`** | Low if ordered | Declare `GET(':id')` after `GET('crawl-status')`. Nest matches method+path; literals first is existing convention (`controller.ts:77-82`) |
| **Stale list row vs server** | Low after GET | Page fetch wins; drop passing the row as source of truth |
| **Orphan R2** if upload then leave without Save | Existing | Same as dialog. Do not add cleanup |
| **Watermark in-flight + refresh** | Existing | Server may finish; client pending lost. Toast already hedges (`mutations.ts:23-33`) |
| **QueryClient `refetchOnWindowFocus: false`** | Low | After watermark, rely on mutation invalidate, not focus |
| **Modularization** | Process | dialog 367 / fields 261 / list 223 already over 200. Extract is also a cleanup |

---

## 7. Suggested page UX (fit existing design)

- Back: ghost + ArrowLeft → `/admin/questions` (`admin-user-detail.tsx:34-38`).
- Title: question title or "Sửa câu hỏi". Read-only `Badge` for `status`. Do **not** move publish/archive onto the page (stay on list).
- Card + same shadcn form controls (`docs/design-guidelines.md:46-48`, `code-standards.md:42`).
- Allow larger preview than `max-h-48` on page only (prop on `QuestionImagePreview`).
- Footer sticky: Hủy = back (if dirty, confirm). Lưu = update then `navigate({ to: "/admin/questions" })` + invalidate.
- 404 / error copy like user detail (`admin-user-detail.tsx:41-48`).

---

## 8. Source credibility

| Source | Weight | Used for |
|---|---|---|
| Live web/API/contracts | Highest | Current flow, missing GET :id |
| TanStack Router official file-routing + concepts | Highest | layout / index / `$param` / trailing `_` |
| TanStack Query official invalidation | Highest | prefix `["admin","questions"]` vs `["admin","question", id]` |
| `docs/system-architecture.md` + `code-standards.md` | High (project) | admin surface, file-route convention, Query vs Zustand |
| Plan `260807` phase-04 | High historical | Dialog was an explicit choice, not accident |
| `docs/design-guidelines.md` | Low for this | No admin-form rules; cards/shadcn/sidebar only |

Tutorials not used.

---

## 9. Adoption risk

- **Maturity:** first-party Nest + existing TanStack file routes. No new library.
- **Community:** N/A (app code). Router plugin already generates tree.
- **Breaking:** none public. Admin-only. `routeTree.gen.ts` churn expected.
- **Abandonment:** none. Risk is **forking form logic**, not the route.
- **Team skill:** already shipped users `$userId` + this dialog. Lowest-surprise path.

---

## 10. Architectural fit

Fits. Admin already: file route + thin route file + feature component + `queryOptions` + `api-client` + contracts Zod + `AdminGate`.

Prerequisite API is a small `getById` next to `update`/`removeWatermark` (they already `findOne`).

KISS: one form component, two chrome. DRY: do not copy watermark/upload. YAGNI: no create page, no `sourceImageUrl` on GET v1, no publish controls on edit page.

---

## Limitations

- Did not run the app or measure dialog scroll on real Task 1 images.
- Did not design filter-URL schema (worth a follow-up if operators deep-link then expect the same page).
- Did not evaluate exposing `hasSourceImage` on GET (nice for hiding watermark on admin-only images).
- Did not review Playwright admin specs (none found for this dialog).

---

## Unresolved questions

1. Persist list `page`/`task`/`status`/`search` as index `validateSearch` in the same PR, or accept reset (users already reset)?
2. Dirty-leave: confirm only, or also `beforeunload`?
3. After Save: stay on page (common CMS) or navigate back to list (closer to current dialog-close)?
4. Expose `sourceImageUrl` / `hasSourceImage` on GET :id, or keep watermark always visible when `imageUrl` exists?

---

Status: DONE  
Summary: Edit is a list-row Dialog with no GET :id; dedicated `/admin/questions/$questionId` should copy the users layout/index/$id pattern, extract the shared form, and add admin GET :id. Create stays a dialog.  
Concerns/Blockers: GET :id is a hard prerequisite; `questions.tsx` must become an Outlet layout or the new child never renders.
