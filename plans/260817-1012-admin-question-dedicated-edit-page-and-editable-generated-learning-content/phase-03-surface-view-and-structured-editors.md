---
title: "Phase 3: Surface view and structured editors"
status: done
phase: 3
priority: P1
effort: 1.0d
dependencies: [2]
---

# Phase 3: Surface view and structured editors

## Overview

Trên `/admin/questions/$questionId`: 3 tab (Hướng dẫn / Collocations / Bài mẫu). Mỗi tab = props-only **view** (extract từ public renderers) + **structured editor** + 1 nút Save riêng. Empty/stale/legacy banners. Published spend warning. **Không** generate / "Tạo" / "Tạo lại" / "Tạo tất cả".

Context: [researcher-02](./reports/researcher-02-learning-content-edit.md), public `AIGuide` (`writing-guide-panel.tsx:161-196`). Locked #3 #4 #6 #8.

## Requirements

**Functional**

- Tabs shadcn (`apps/web/src/app/components/ui/tabs.tsx` — precedent `question-selection.tsx:7,132`). Labels VI: "Hướng dẫn viết" / "Collocations" / "Bài mẫu".
- Mỗi tab `useQuery` riêng: key `["admin","question-surface", questionId, kind]` (`kind` = `writing-guide` | `collocations` | `sample-essay`). `staleTime: 30_000`. `retry: false`.
- GET 404 → **empty state trong tab**, không 404 page. Client **clone `fetchAdminUser`** (`ApiHttpError` + `encodeURIComponent`). **Cấm** copy `fetchWritingGuide` (`api-client.ts:81-86` throw `Error` không `.status`). queryFn: 404 → `null` (không `isError` page).
- Copy VI empty (absent): "Chưa generate (dùng prewarm hoặc plan 196). Plan này không có nút Tạo."
- Copy unparseable (nếu API phân 422/404 body): "Cache hỏng — không sửa được trên form; generate lại ở plan 196."
- Create → `$id`: 3 tab empty là **đúng** (draft mới không cache). Editors chỉ sống khi cache đã có (prewarm / visitor published / 196 POST).
- GET 200:
  - `validity === 'current'` — editor + view
  - `validity === 'stale'` — banner vàng + editor + view
  - Essay `validity === 'legacy'` — **view-only**, banner: "Bài mẫu legacy (trước framework). Không sửa trên form này." **Không** mount essay PATCH form
- Stale essay banner (hash lệch): "Bài mẫu lệch hướng dẫn/collocation hiện tại. Nếu đề đang published, visitor kế có thể bị AI tạo lại bài mẫu (tốn token)."
- Published + Save guide/collo + `cascade.publicWillLazyRegenerate` → toast/banner: "Đề đang published. Lưu sẽ làm bài mẫu stale — user public GET bài mẫu có thể tốn token AI."
- **3 Save riêng** (không 1 nút global). Disable khi không dirty / pending — **trừ** essay `validity==='stale'`: hiện nút **"Gắn lại hash"** (re-anchor, body sections cũ, skip floor). Content dirty → Save thường (floor official).
- **Lock section count/order** (guide + essay): không add/remove/reorder section. T1 titles Body 1/Body 2 read-only. Essay ids cố định (`sample-essay-model-output.ts:9-12`).
- Cover kinds **GET 200 thật**: T2 `intro/body/conclusion/paraphrasing` + T1 `t1-introduction/t1-overview/t1-body`. **`generic` không GET 200** (parse T1/T2 fail → 404 — `writing-guide-model-output.ts:106-118`). Cắt editor generic khỏi success. Contract union vẫn 8 kinds; UI không claim generic path.
- `sampleAnswer` trên form metadata **không** bind essay tab.

**Non-functional**

- Extract public renderers **props-only**. Cấm admin gọi `writingGuideQueryOptions` / `fetchWritingGuide` (public lazy-gen — `api-client.ts:81-89`, `writing-questions.controller.ts:54-66`).
- Không refactor `WritingGuidePanel` / `CollocationSuggestionsPanel` sang dual-fetch.
- File >200 dòng → tách kebab-case. Không nhét hết vào `admin-question-edit-page.tsx`.
- Invalidate sau Save: surface key đó + essay key (guide/collo Save làm essay stale) + `["admin","question",id]` (`updatedAt`) + list prefix.
- Không Zustand.

## Architecture

```
AdminQuestionEditPage
  metadata card (Phase 2 form)
  Tabs
    writing-guide → GET admin .../writing-guide
      WritingGuideSectionsView(sections)     // extracted
      AdminWritingGuideEditor(sections locked)
      [Lưu hướng dẫn]
    collocations → GET admin .../collocations
      CollocationGroupsView(groups)
      AdminCollocationEditor
      [Lưu collocations]
    sample-essay → GET admin .../sample-essay
      AdminSampleEssayView(sections)
      AdminSampleEssayEditor | legacy view-only
      [Lưu bài mẫu] if framework
```

**Guide lock**

- T2 parseable: đúng roles `intro + body + body + conclusion + paraphrasing+` (`writing-guide-model-output.ts:106-118`). Editor iterate existing array; disable add/remove. Extra paraphrasing (nếu cache có >1) giữ nguyên count.
- T1: đúng 4, order `t1-introduction`, `t1-overview`, `t1-body` title Body 1, `t1-body` Body 2 (`:128-138`). Title body read-only.
- Không mount editor `generic` (GET 404). Không convert kind.
- `body.ideas`: giữ length 1–2 như cache; không thêm idea thứ 3 (schema max 2). Connector select chỉ khi 2 ideas.
- `paraphrasing.chains`: sửa text; add/remove **step** trong chain (min 2); add/remove **chain** (min 1). Không thêm section mới.
- `t1-overview.visualType`: select enum `no-change|changes-over-time|map|process`.

**Collo editor:** add/remove group + item. Min 1 group, mỗi group min 1 item (parser `:331-343`). Category/phrase/meaning required trim.

**Essay editor:** 4 textarea đúng id. T1: `introduction overview body1 body2`. T2: `introduction body1 body2 conclusion`. Không đổi id.

**No-op Save:** client vẫn POST; server skip `generatedAt` (Phase 1). FE không tự skip trừ khi `!isDirty`.

## Related Code Files

**Create**

- `apps/web/src/app/components/essay-submission/writing-guide-section-views.tsx` — move `AIGuide` + T2 views (`IntroSectionView` `BodySectionView` `ConclusionSectionView` `ParaphrasingSectionView` `GenericSectionView` `IdeaChain`) từ `writing-guide-panel.tsx:161+`. Export `WritingGuideSectionsView`.
- `apps/web/src/app/components/essay-submission/collocation-groups-view.tsx` — extract `CollocationGroupSection` + list (`collocation-suggestions-panel.tsx:143-171`). Props: `groups`.
- `apps/web/src/app/components/admin-question-learning-surfaces.tsx` — tabs shell + banners + 3 Save wiring
- `apps/web/src/app/components/admin-writing-guide-editor.tsx` — structured fields per kind
- `apps/web/src/app/components/admin-collocation-editor.tsx`
- `apps/web/src/app/components/admin-sample-essay-editor.tsx` + view (hoặc `admin-sample-essay-view.tsx`)
- `apps/web/src/app/components/admin-question-learning-content.test.ts` — lock helpers + 404→empty + badge/validity mapping (pure, no mount nếu nặng)

**Modify**

- `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` — import extracted view; **giữ** self-fetch public GET
- `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx` — import extracted groups view; giữ public fetch + fallback static
- `apps/web/src/app/components/admin-question-edit-page.tsx` — mount surfaces dưới metadata form (Phase 2 file; **sau** Phase 2 xong)
- `apps/web/src/app/api-client.ts` — `fetchAdminQuestionWritingGuide|Collocations|SampleEssay`, `updateAdminQuestionWritingGuide|Collocations|SampleEssay`
- `apps/web/src/app/server-state-query-options.ts` — 3 `adminQuestionSurfaceQueryOptions`
- `apps/web/src/app/hooks/use-admin-question-mutations.ts` — 3 surface mutations; invalidate onSuccess **và** onError (timeout hedge, giống watermark `:84-91`)

**Reuse:** `writing-guide-section-primitives.tsx`, `writing-guide-task1-section-views.tsx` (T1 views đã tách `:12-45`), `ui/tabs.tsx`, `ui/alert.tsx`.

**Delete:** none

**Do not create:** generate buttons, `admin-question-ai-review-dialog.tsx` (260815 Phase 3 cũ — superseded).

## Implementation Steps

1. **Extract view (public không đổi hành vi)**
   - `WritingGuideSectionsView({ sections })` = current `AIGuide` switch 8 kinds (`writing-guide-panel.tsx:170-192`).
   - Panel tiếp tục `useQuery(writingGuideQueryOptions)` rồi truyền `guide.sections`.
   - `CollocationGroupsView({ groups })` không fetch, không fallback static (fallback ở lại public panel `:119-134`).
   - Public tests/typecheck: panel vẫn compile.

2. **API client**
   ```
   GET  /admin/questions/:id/writing-guide|collocations|sample-essay
   PATCH same + JSON body { sections } | { groups }
   ```
   Clone `fetchAdminUser` (`ApiHttpError`). **Không** "giữ" public fetch. Query `retry: false`. **queryFn returns `null` on 404**. Other HTTP → throw.

3. **Mutations**
   - `updateGuideMutation` etc. Body từ editor.
   - onSuccess: toast "Đã lưu hướng dẫn/collocations/bài mẫu."; nếu `cascade.publicWillLazyRegenerate` thêm toast warning (copy trên).
   - Invalidate: `["admin","question-surface", id, kind]`, luôn `sample-essay` sau guide/collo, `["admin","question", id]`, `["admin","questions"]`.
   - onError: invalidate cùng set (server có thể đã write).

4. **`AdminQuestionLearningSurfaces`**
   - Tabs default `writing-guide`.
   - Per-tab query + banner + view + editor + Save.
   - Empty: Alert, **không** editor.
   - Legacy essay: view + Alert, không Save.
   - `question.status === 'published'` hiện spend hint cố định trên 2 tab guide/collo (dù chưa Save).

5. **Guide editor**
   - Controlled copy of `sections` từ GET. Reset khi query data đổi (`generatedAt` key).
   - Switch `kind` → fields:
     | kind | fields |
     |------|--------|
     | `intro` | paraphraseHint, thesisHint |
     | `body` | title, topicSentence, ideas[].idea/explain/example/effect, connector `and\|or` |
     | `conclusion` | summary, restate |
     | `paraphrasing` | chains[][] |
     | `t1-introduction` | paraphraseHint |
     | `t1-overview` | visualType select, overviewHint |
     | `t1-body` | title (read-only), dataGrouping, comparisonFocus |
   - `body.collocations` legacy: không hiện editor; PATCH gửi `[]` hoặc giữ parsed (parser generate strip — admin parse cũng `stripBodyCollocations` `:97-99`). Gửi `collocations: []` trên body sections.
   - Helper `assertLockedGuideShape(task, original, draft)`: same length, same kinds order, T1 titles. Unit test.

6. **Collo + essay editors**
   - Collo: array field groups/items. Save `{ groups }`.
   - Essay: map `SAMPLE_SECTION_IDS` theo `question.task` (từ metadata query). Save `{ sections: [{id, content}] }`.

7. **Page compose** — `admin-question-edit-page.tsx`: metadata form rồi `<AdminQuestionLearningSurfaces questionId status task />`. Surfaces `enabled` khi metadata query success (cần `task` cho editor lock).

8. **Tests**
   - `assertLockedGuideShape` reject add/remove/reorder.
   - 404 → empty mapping.
   - `validity` → banner kind.
   - Grep implement xong: `apps/web/src/app/components/admin-question*` không chứa `Tạo lại` / `generateAdmin` / `force=`.
   - Public panel vẫn import view (typecheck).

9. **Verify:** build contracts → `pnpm --filter @writebuddy/web typecheck` + `pnpm --filter @writebuddy/web test`.

## Todo

- [x] Extract `WritingGuideSectionsView` + `CollocationGroupsView` (public behavior unchanged)
- [x] Admin surface GET/PATCH client + query options + mutations + invalidate
- [x] Tabs + empty/stale/legacy/published banners (VI copy)
- [x] Guide editor T1 4 + T2 5 + lock helper + tests
- [x] Collo editor + essay editor (legacy view-only)
- [x] 3 Save; no generate
- [x] typecheck + web tests

## Success Criteria

- [x] 3 tab render view từ admin GET (draft OK)
- [x] Empty cache = empty copy, page `/admin/questions/$id` vẫn 200
- [x] Stale essay banner; published Save guide → spend toast khi cascade true
- [x] Không add/remove guide/essay sections trên UI
- [x] T2 5 role + T1 4 scaffold có field editor (không generic GET path)
- [x] Legacy essay không Save
- [x] 3 Save riêng; 0 generate button
- [x] Public student guide/collo panels không regress (vẫn self-fetch public)
- [x] typecheck + targeted web tests green

## Risk Assessment

| Risk | L×I | Signal | Response |
|------|-----|--------|----------|
| Extract làm public panel fallback sai | M×H | Student guide trống / luôn generic | Panel giữ fetch + error → `Task1Guide`/`Task2Guide` (`writing-guide-panel.tsx:111-119`); chỉ move render |
| Admin dùng public GET → spend / 404 draft | H nếu nhầm | Network tab `/writing-questions/:id/writing-guide` | Code review: chỉ `/admin/questions/:id/...` |
| Unlock section count → PATCH 400 `missing_sections` | M×M | Save fail T2 | Lock helper + disable add |
| 1 global Save nhầm | L×M | 1 button | 3 footers in-tab |
| File ownership vs Phase 2 `edit-page.tsx` | — | git conflict | Sequential only |
| Query 404 throw → page error boundary | M×H | Cả trang đỏ khi thiếu cache | queryFn `null` on 404 |

## Security Considerations

- Admin GET/PATCH only (Bearer + AdminGuard). Không expose `sourceHash` trên FE types (contracts không có field).
- Editor text = controlled strings, render text (extracted views không `dangerouslySetInnerHTML`).
- Published spend: warn, không silent. Không gọi public GET "để preview".
- Archived: tabs vẫn GET/PATCH (locked #10).

## Next Steps

Phase 4: rewrite 260815 Phase 3 (drop dialog, giữ badges); docs; verify. GET 404-on-stale **đã** xóa khỏi 260815 phase-02 lúc plan. Generate **không** vào phase này.
