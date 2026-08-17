---
title: "Phase 4: Amend 260815 and verify"
status: todo
phase: 4
priority: P2
effort: 0.25d
dependencies: [1, 2, 3]
---

# Phase 4: Amend 260815 + docs + verify

## Overview

Đồng bộ plan 260815 với GET `200+validity` (thay 404-on-stale) và **bỏ review dialog**. Docs minor cho route admin mới. Chạy lệnh verify đầy đủ. **Không** product generate UI.

Planning session set `blockedBy`. **Red-team 2026-08-17:** GET 404-on-stale + `hasWritingGuide` version-only **đã amend lúc plan** (`phase-02` = 3 POST only; `phase-01` flags = `isFreshGuide`). Phase 4 **không** làm lại GET. Còn: rewrite Phase 3 dialog → badges/warning; docs; verify.

## Requirements

**Functional**

- Amend `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/`:
  - GET review: **reuse** 3 GET của plan này. **Không** implement GET 404-on-stale lần nữa.
  - Stale-parseable = 200 + `validity` (locked #7). 404 = absent/unparseable.
  - Phase 3: **drop** `admin-question-ai-review-dialog.tsx` + row-action mở dialog. **Giữ** list badges G/C/E + publish warning soft.
  - Generate UI: "moves onto `/admin/questions/$questionId` later" — 260815 Phase 3 **không** ship generate trong dialog. Nếu 260815 vẫn muốn generate trong cùng epic: gắn nút lên **edit page này**, không popup. Ngoài scope **plan 260817**.
- `docs/system-architecture.md:214-215`: thêm `GET /admin/questions/:id`; 3 GET + 3 PATCH surface; web route `/admin/questions/$questionId` (edit page, create vẫn Dialog). Không bịa flags list (260815 Phase 1).

**Non-functional**

- Verify commands **đúng** (user lock):
  1. `pnpm --filter @writebuddy/contracts test`
  2. `pnpm --filter @writebuddy/api test` — **full**, không hẹp
  3. `pnpm --filter @writebuddy/contracts build` rồi `pnpm --filter @writebuddy/web typecheck` (web đọc `packages/contracts/dist` — `contracts/package.json` exports `./dist`)
  4. `pnpm --filter @writebuddy/web test`
- Grep: không generate client trong `apps/web/src/app/components/admin-question*` (`generateAdmin`, `force=`, "Tạo lại").
- Grep: không `fetchWritingGuide` / `fetchCollocations` / `fetchSampleEssay` từ admin edit components.

## Architecture

Cross-plan file ownership sau amend:

| Concern | Owner |
|---------|--------|
| GET `:id` metadata | **260817** (shipped Phase 1) |
| 3 GET surface + `validity` | **260817** |
| 3 PATCH surface | **260817** |
| Dedicated edit page + editors | **260817** |
| `allowUnpublished` + POST generate + CollocationService export | **260815** Phase 1–2 |
| List badges + publish warning | **260815** Phase 3 (rewritten) |
| Review dialog | **deleted from 260815** |
| Generate buttons on edit page | **260815 later** (not 260817) |

## Related Code Files

**Modify (plan/docs only unless verify fails)**

- `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md` — Overview/Phases/Success Criteria (frontmatter `blockedBy` đã có từ lúc plan)
- `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-02-api-admin-generate-review-endpoints.md` — GET section
- `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/phase-03-web-admin-generate-buttons-review-dialog.md` — rewrite scope
- `docs/system-architecture.md:207-215` — Admin Ops Layer bullets

**Create / delete product:** none

**Do not:** implement 260815 POST generate; đổi public GET; changelog ồn.

## Implementation Steps

1. **260815 `plan.md` Success Criteria** — dòng hiện tại:
   - "stale entries ... trả **404** đồng nhất với badge" (`plan.md` ~line 71)
   - **Đổi:** GET stale-parseable → 200 + `validity`; badge `has*` vẫn `validity === 'current'` (Phase 1 260815 flags). 404 chỉ absent/unparseable.
   - Goal 2 "review dialog 3 tab" → "review/edit trên `/admin/questions/$questionId` (plan 260817); list giữ badges + publish warning".

2. **260815 `phase-02`** — **đã sửa lúc plan (red-team F3)**. Cook: xác nhận file vẫn "3 POST only / cấm GET 404-on-stale". Nếu bị revert → sửa lại trước khi implement POST.

3. **260815 `phase-03-...md` rewrite**
   - **Drop:** `admin-question-ai-review-dialog.tsx`; row action Sparkles mở dialog; "Tạo tất cả"; dialog 3 tab read-only.
   - **Keep:** badges trên `admin-questions-table.tsx` từ flags list; publish `AlertDialog` draft→published khi thiếu surface (`phase-03:26` hiện tại).
   - **Generate:** không làm trong rewrite tối thiểu. Note: follow-up gắn per-surface generate lên `AdminQuestionLearningSurfaces` (empty state được phép có "Tạo" **chỉ khi** 260815 Phase 3 follow-up; **không** trong 260817).
   - Title/Overview: "badges + publish warning" (bỏ "review dialog").
   - Finding 8/14 generate-specific: chuyển note "khi generate UI lên edit page".
   - Guide kinds: 260815 nói "5 kind" (`phase-03:22`) — **sửa 8** (đã cover 260817 editors).

4. **Docs** — `docs/system-architecture.md`:
   - API bullet `:214`: sau list/create/PATCH, thêm `GET /admin/questions/:id` (mọi status); `GET|PATCH /admin/questions/:id/writing-guide|collocations|sample-essay` (cached-read / human edit, 0 AI; GET `validity`; 404 absent/unparseable).
   - Web bullet `:215`: `/admin/questions/$questionId` dedicated edit; create Dialog; **không** còn "create/edit Dialog" cho edit.
   - Đọc đoạn hiện tại rồi sửa — đừng copy sai `GUIDE_SCHEMA_VERSION` từ changelog cũ.

5. **Grep gates**
   ```
   rg -n "fetchWritingGuide|fetchCollocations|fetchSampleEssay" apps/web/src/app/components/admin-question*
   rg -n "generateAdmin|Tạo lại|force=" apps/web/src/app/components/admin-question*
   rg -n "getOrGenerate" apps/api/src/admin/admin-question-learning-content.service.ts
   ```
   All empty / no generate.

6. **Verify commands** (thứ tự):
   ```bash
   pnpm --filter @writebuddy/contracts test
   pnpm --filter @writebuddy/api test
   pnpm --filter @writebuddy/contracts build
   pnpm --filter @writebuddy/web typecheck
   pnpm --filter @writebuddy/web test
   ```
   Fail → fix, **không** skip/weaken.

7. **Smoke manual** (dev): list → pencil → URL; create → `$id`; Save metadata stay; tab empty draft; không nút Tạo.

## Todo

- [ ] Amend 260815 plan.md success/overview (GET validity; no dialog)
- [ ] Amend 260815 phase-02 (GET owned by 260817)
- [ ] Rewrite 260815 phase-03 (badges + publish warning only)
- [ ] `docs/system-architecture.md:214-215`
- [ ] Grep no generate / no public GET from admin edit
- [ ] contracts test → api test full → contracts build → web typecheck → web test

## Success Criteria

- [ ] 260815 không còn spec review dialog như UX review chính
- [ ] 260815 Phase 2 không đụng GET 404-on-stale
- [ ] Docs nêu route edit + 6 surface routes + GET `:id`
- [ ] Mọi lệnh verify green
- [ ] Product 260817: 0 generate

## Risk Assessment

| Risk | L×I | Signal | Response |
|------|-----|--------|----------|
| Sửa 260815 làm Phase 1–2 generate bị hiểu là blocked | M×M | Cook 260815 dừng hết | Prose: chỉ Phase 3 dialog; Phase 1–2 unblocked |
| Docs ghi flags/`hasWritingGuide` như đã ship | L×L | Docs sai | Chỉ ghi routes 260817; flags = 260815 |
| API test full chậm / flake sẵn | M×M | Unrelated fail | Không skip; isolate flake vs regression 260817 |
| Web typecheck stale contracts dist | M×H | Missing exports | Luôn `contracts build` trước |

## Security Considerations

Docs không lộ `sourceHash`/`ADMIN_USER_IDS` values. Verify không log secrets. Không thêm public unauthenticated write.

## Next Steps

Plan 260817 **done** sau verify. Handoff: `/ak:cook` xong thì 260815 Phase 3 rewrite (badges/warning) + Phase 1–2 generate. Generate buttons trên edit page = follow-up 260815, không mở lại scope 260817.
