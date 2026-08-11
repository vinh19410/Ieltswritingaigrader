---
title: "admin question type dropdown"
description: "Đổi field Type trong popup Sửa/Thêm câu hỏi (admin) từ text input thành dropdown, filter theo Task; siết schema backend về essayTypeSchema."
status: completed
priority: P2
effort: "2-3h"
tags: [admin, ui, contracts, ielts]
created: 2026-08-10
---

# admin question type dropdown

## Overview

Field **Type** trong popup `Sửa câu hỏi` / `Thêm câu hỏi` (admin console) hiện là free-text `<Input>`. Đổi thành `<Select>` (dropdown) với danh sách options bám theo `essayTypeSchema`, filter theo Task đang chọn (task1 → chart types, task2 → essay types). Đồng thời siết schema backend admin create/update từ `z.string()` về `essayTypeSchema` để chặn giá trị lạ ở API layer.

Component chính: `apps/web/src/app/components/admin-question-form-dialog.tsx:158`.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Field Type trong admin form popup là dropdown, filter theo Task đang chọn | P1 |
| 2 | Admin form dùng constants `TASK1_ESSAY_TYPES` / `TASK2_ESSAY_TYPES` từ `@writebuddy/contracts` (không tạo enum riêng); UI user-facing giữ list curated local — KHÔNG share | P1 |
| 3 | Admin create/update API validate `type` bằng `essayTypeSchema` | P2 |
| 4 | Không phá edit các record trong DB — bảo đảm bằng DB safety gate (Phase 1) trước khi ship, không bằng legacy UI machinery | P1 |

## Non-goals

- Không rename/hợp nhất giá trị enum (giữ nguyên 18 giá trị hiện có, kể cả cặp gần trùng như `advantages` vs `advantages and disadvantages`).
- Không sửa crawler/importer (đã sinh subset an toàn của `essayTypeSchema`).
- Không sửa UI `EssaySubmission` / `custom-question-setup.tsx` phía user (đã có dropdown riêng với list local curated; giữ nguyên để tránh đổi ngầm UI user-facing).
- Không migrate dữ liệu DB.
- Không xử lý legacy value ở UI: Phase 1 có DB safety gate — nếu prod/dev DB có `type` ngoài enum thì STOP, không ship. Sau gate, legacy case không tồn tại → không cần machinery riêng.

## Constraints

- Không thay đổi shape `AdminWritingQuestionResponse.type` (giữ `z.string()` để tương thích record legacy nếu có).
- Không đổi tên `EssayType` / `essayTypeSchema` (đã dùng ở nhiều nơi).
- Follow YAGNI/KISS/DRY: reuse `essayTypeSchema` thay vì tạo enum mới.
- Trước khi ship: verify tất cả record `writing-questions` trong DB **dev VÀ prod (readonly)** có `type ∈ essayTypeSchema`.

## Phases

| # | Phase | Status | Dependencies |
|---|-------|--------|--------------|
| 1 | [Contracts: expose task-scoped type constants + siết admin schema](./phase-01-contracts.md) | Completed | — |
| 2 | [UI: đổi Type field thành Select filter theo Task](./phase-02-ui-dropdown.md) | Completed | Phase 1 |

## Success Criteria

- [x] Popup Sửa/Thêm câu hỏi hiển thị Type là dropdown thay vì text input.
- [x] Khi chọn Task 1, dropdown chỉ hiện chart types (`bar chart`, `line graph`, `pie chart`, `table`, `map`, `process`, `mixed`, `unknown`).
- [x] Khi chọn Task 2, dropdown chỉ hiện essay types (`opinion`, `discussion`, `agree or disagree`, `advantages and disadvantages`, `advantages`, `causes, problems and solutions`, `two-part question`, `positive or negative development`, `problem-solution`, `report`).
- [x] Khi user đổi Task, nếu `type` hiện tại không thuộc list mới → reset về default của task đó (`bar chart` cho task1, `opinion` cho task2 — khớp `DEFAULT_ESSAY_TYPE` ở `custom-question-setup.tsx:28`, dùng lại số cho consistency, không import).
- [x] Edit một record cũ có `type` hợp lệ → dropdown hiển thị đúng giá trị đó.
- [x] Admin create/update API reject payload có `type` ngoài `essayTypeSchema` (400 Bad Request).
- [x] `pnpm run typecheck`, `pnpm run check`, `pnpm test` pass.
- [x] Verify DB **dev VÀ prod (readonly)**: mọi record `writing-questions.type` ∈ `essayTypeSchema` (script check-only trước khi merge). Prod là nguồn drift thực tế nhất vì crawler đã chạy trên prod.
- [x] UI user-facing (`EssaySubmission`, `custom-question-setup`) KHÔNG đổi option list — verify bằng manual smoke test.

## Ship

Shipped pre-PR-#175 (develop). Bundled vào v0.0.36 qua PR #175 (merge `9841aa2a`). Code verify: `admin-question-form-dialog.tsx:6-8,262-272` (Select + `TASK1_ESSAY_TYPES`/`TASK2_ESSAY_TYPES`), `admin-writing-questions-contracts.ts:61,82` (`type: essayTypeSchema`).

## Risks

| Risk | Mitigation | Signal & Response |
|------|-----------|-------------------|
| DB (dev/prod) có record `type` ngoài enum → siết backend gây 400 khi admin edit | Chạy aggregate readonly trên **cả dev và prod** trước ship. Nếu có giá trị lạ → mở rộng enum thay vì migrate | Signal: aggregate trả record ngoài enum. Response: extend `essayTypeSchema` trong Phase 1 (không migrate silent). |
| Effect reset-theo-task chạy sau `form.reset(toFormValues(editingQuestion))` clobber giá trị đang edit | Effect chỉ reset khi `type` hiện tại KHÔNG thuộc list mới; sau DB gate, mọi record hợp lệ → không bị clobber. Ref flag `hasInitialized` để guard nếu cần | Signal: mở edit record task2/`opinion` → Type field phải giữ nguyên, không về `bar chart`. |
| Đổi task reset type có thể mất data user đang nhập | Task1/Task2 lists disjoint → luôn reset khi đổi task; đây là behavior đúng, có ghi rõ trong UX | Signal: manual test — tạo mới, đổi task giữa chừng. |
| Refactor DRY vô tình đổi option list ở UI user-facing (`custom-question-setup.tsx`) | KHÔNG refactor `custom-question-setup.tsx` để dùng chung constants với admin. Giữ list local curated ở user-facing; admin có full list riêng từ contracts | Signal: manual test `/checker` → dropdown user-facing không đổi (không xuất hiện `unknown`, `advantages`, `problem-solution`, `report`). |

## Open Questions

- Có cần migrate record `writing-questions` cũ nếu tìm thấy `type` ngoài enum không? *(Đã chốt: KHÔNG — mở rộng enum thay vì migrate.)*
- Có cần label song ngữ (VI/EN) cho từng option dropdown, hay giữ raw enum value như `custom-question-setup.tsx` hiện tại? *(Đã chốt: giữ raw để nhất quán với UI user-facing.)*

## Validation Log

### Verification Results
- Claims checked: 10
- Verified: 10 | Failed: 0 | Unverified: 0
- Tier: Light (2 phases)
- Evidence:
  - `essayTypeSchema` 18 values — `packages/contracts/src/grading-contracts.ts:4-9`
  - `adminWritingQuestionCreateSchema.type` still `z.string().trim().min(1)` — `admin-writing-questions-contracts.ts:60`
  - Type field is `QuestionInputField` free text — `admin-question-form-dialog.tsx:158`
  - Task Select pattern already present — `admin-question-form-dialog.tsx:137-157`
  - User-facing curated lists local (no `unknown`/`report`) — `custom-question-setup.tsx:18-27`
  - DB safety (readonly): `writing_questions` 1075 docs, 14 distinct types, **outsideEnum: []**
- Open questions locked to recommended answers (no migrate; raw labels).
- Consistency fix: phase-01/02 no longer claim refactor of `custom-question-setup.tsx` (matches Kongming GO_WITH_CHANGES).

### Whole-Plan Consistency Sweep
- Stale "refactor custom-question-setup" claims removed from phase-01/02 overviews.
- Zero unresolved contradictions. Ready to cook.

## Red Team Review

| # | Severity | Finding | Disposition | Rationale |
|---|----------|---------|-------------|-----------|
| 1 | High | Effect reset clobber edit `type` | Accept (already in plan) | `isInitializingRef` + microtask guard required; test task2/opinion open |
| 2 | Medium | Prod cluster drift after ship | Accept (already in plan) | DB gate clean now; monitor 400 on admin update 24h if separate prod URI unavailable |
| 3 | Medium | DRY-refactor user-facing options | Reject as risk | Explicit non-goal; no code path touches custom-question-setup |
| 4 | Low | Collection name plan said `writing-questions` vs real `writing_questions` | Accept doc note | Gate used correct collection; no code change |

### Whole-Plan Consistency Sweep
- Accepted items already encoded in phase risk/mitigation.
- No additional plan edits required beyond consistency fix above.

<!-- slug: admin-question-type-dropdown -->
