---
title: "Admin feedback detail and status toggle"
description: "Tại /admin/feedback: admin xem chi tiết feedback qua dialog, chuyển đổi status pending ↔ processed (badge + switch + filter theo status). Không migration, không index mới."
status: completed
priority: P2
effort: 4h
issue: ""
branch: develop
tags: [feature, admin, feedback, api, web]
blockedBy: []
blocks: []
created: 2026-08-25
---

# Admin feedback detail and status toggle

## Overview

`/admin/feedback` inbox hiện là bảng read-only 6 cột (When/Type/Message/Contact/Context/User) với pagination. Admin không xem đầy đủ chi tiết một feedback và không đánh dấu được feedback đã xử lý hay chưa. Plan thêm: status nhị phân `pending | processed` trên Mongo `feedback` (field mới, default `pending`, không backfill), endpoint `PATCH /admin/feedback/:id/status` (AdminGuard), cột Status + Switch toggle + filter All/Pending/Processed + badge trên list, và dialog chi tiết (message đầy đủ + toàn bộ context + toggle). Tái dùng pattern `setAdminQuestionStatus` của admin questions.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Contract + API: `status`/`processedAt` trên `AdminFeedbackItem`, query `status` filter, `PATCH /admin/feedback/:id/status` | P1 |
| 2 | List UI: cột Status (badge), Switch toggle hai chiều, filter Select All/Pending/Processed (reset page), truncate message 2 dòng | P1 |
| 3 | Dialog chi tiết: message đầy đủ `whitespace-pre-wrap`, type, allowContact, createdAt, processedAt, userId, context chips, toggle trong dialog | P1 |
| 4 | Test: contracts (status parse + item yêu cầu status), service (filter $or legacy + null, 404, ObjectId filter, revert clears processedAt), guard-wiring AdminController, web helper | P1 |

## Constraints (locked — do not reverse)

- HOLD scope (user chọn có filter). Deliver: dialog + toggle hai chiều + filter + badge. Không thêm gì khác.
- Status là enum 2 giá trị `pending | processed` — không thêm trạng thái trung gian, không `processedBy`/notes/assignee.
- Doc cũ thiếu field `status` → đọc thành `pending`. Không migration, không backfill, không index mới.
- `PATCH` đặt trên `AdminController` (class-level `AuthGuard + AdminGuard`) — TUYỆT ĐỐI không đặt trên `FeedbackController` (chỉ AuthGuard, user thường gọi được).
- Id không hợp lệ HOẶC doc không tồn tại → `404 NotFoundException` (pattern `requireObjectId`, `admin-writing-questions.service.ts:540-543`). Không 400 cho bad id.
- `countDocuments` và `find` dùng chung một filter object — tránh total/totalPages sai khi filter.
- Filter `pending` dùng `$or: [{status:'pending'},{status:{$exists:false}},{status:null}]` (nuốt legacy doc thiếu field VÀ doc `status: null` — khớp semantics mapper `?? 'pending'`); `processed` dùng `{status:'processed'}`. Không dùng `$ne`.
- Revert processed → pending set `processedAt: null` (qua `$set`, không `$unset`).
- Message là plain text — không bao giờ `dangerouslySetInnerHTML`.
- Toast tiếng Việt theo `use-admin-question-mutations.ts:97-104`; table label tiếng Anh theo inbox hiện tại.

## Architecture sketch

```
AdminFeedbackInbox (/admin/feedback)
  useQuery ["admin","feedback",{page,limit,status}]   (status omit khi All)
  filter Select → setPage(1)
  row: Badge + Switch (checked = processed, disabled khi mutation của row đang bay)
       "Details" → AdminFeedbackDetailDialog (snapshot từ list/mutation response)
  useMutation updateAdminFeedbackStatus(id, status)
    → PATCH /admin/feedback/:id/status  (AdminController: AuthGuard + AdminGuard)
    → adminFeedbackSetStatusSchema.safeParse → 400 issues | service
    → FeedbackService.setStatusForAdmin: 404 bad/missing id | findOneAndUpdate $set
    → invalidate ["admin","feedback"] + toast.error on fail
```

**Mapper dùng chung** `toAdminItem(row)`: `status: row.status ?? 'pending'`, `processedAt: row.processedAt instanceof Date ? toISOString() : null` — list và setStatus trả về cùng shape.

**Filter builder dùng chung** `buildFeedbackFilter(status)`: `pending` → `$or` legacy; `processed` → exact; undefined → `{}`. Truyền vào CẢ `find` lẫn `countDocuments`.

## Data flow

| Stage | In | Transform | Out |
|-------|----|-----------|-----|
| List | `?page&limit&status?` | zod parse; shared filter; sort createdAt desc | items + status/processedAt mapped |
| Toggle | `{status}` body | safeParse → 400; ObjectId/exists → 404; `$set {status, processedAt}` | updated `AdminFeedbackItem` |
| Revert | `{status:'pending'}` | same path, `processedAt: null` | updated item |
| Create (FAB) | existing `POST /feedback` | thêm `status: 'pending'` khi insert | unchanged response |

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|-------------|------|--------|
| Predecessor (shipped, do not reopen) | `plans/260822-1543-feedback-context-admin-trace/` | completed |
| `plans/260824-1213-grading-rewrite-wait-ux/` | không giao file — khác phân vùng hoàn toàn | in-progress |

## Phases

| # | Phase | Status | Depends | Effort | File ownership |
|---|-------|--------|---------|--------|----------------|
| 1 | [Contracts and API status write path](./phase-01-start.md) | Pending | — | 2h | `packages/contracts/src/feedback-contracts.ts`, `packages/contracts/test/feedback-contracts.test.ts`, `apps/api/src/feedback/feedback.service.ts`, `apps/api/src/feedback/feedback.service.test.ts`, `apps/api/src/admin/admin.controller.ts`, `apps/api/src/admin/admin.controller.guard-wiring.test.ts` (create) |
| 2 | [Admin inbox UI](./phase-02-admin-inbox-ui.md) | Pending | 1 | 2.5h | `apps/web/src/app/api-client.ts`, `apps/web/src/app/components/admin-feedback-inbox.tsx`, `apps/web/src/app/components/admin-feedback-detail-dialog.tsx` (create), `apps/web/src/app/components/feedback-status.ts` (create), `apps/web/test/feedback-status.test.ts` (create), `docs/system-architecture.md` |

## Success Criteria

- [ ] Filter `pending` trả về cả legacy doc không có field `status` lẫn doc `status: null`; `processed` không bao gồm legacy; `total`/`totalPages` khớp filter (count + find dùng cùng filter).
- [ ] Toggle pending ↔ processed cập nhật badge + switch ngay sau invalidate; revert đưa `processedAt` về `null`; dialog toggle cập nhật snapshot trong dialog từ mutation response (switch dialog không nhảy ngược).
- [ ] Id sai định dạng hoặc doc không tồn tại → 404; filter `_id` truyền cho `findOneAndUpdate` là ObjectId instance (test assert); body sai enum → 400 kèm issues; non-admin → 403; user thường (chỉ AuthGuard) không có route nào set status — enforce bằng guard-wiring test theo precedent `admin-writing-questions.controller.guard-wiring.test.ts`.
- [ ] `All` không gửi param `status` (không 400); đổi filter reset về page 1; empty-state filter ≠ "No feedback yet."; page vượt `totalPages` sau khi row rời filter được tự clamp.
- [ ] Dialog hiển thị message đầy đủ (list truncate 2 dòng), mọi trường context, và toggle hoạt động; row biến mất khỏi list do filter không làm dialog crash (dùng snapshot, cập nhật từ mutation response).
- [ ] Switch của row đang mutate bị disable (kể cả switch trong dialog); toast lỗi tiếng Việt khi fail; filter Select luôn hiển thị khi đổi filter (đặt ngoài vùng render điều kiện theo data).
- [ ] `create()` insert `status: 'pending'`; contract test: item thiếu `status` fail parse (service luôn map); mọi chỗ đọc `item.status` trên UI đều qua helper normalize (chấp nhận `undefined`).
- [ ] Focused tests xanh: contracts + feedback service + guard-wiring + web helper; typecheck workspace xanh.

## Out of scope

- Trang detail riêng `/admin/feedback/$id`, `GET /admin/feedback/:id` (dialog không cần thêm request).
- Migration/backfill field `status`, index mới (`{status:1, createdAt:-1}`).
- `processedBy`, notes, assignee, optimistic update, bulk toggle.
- Đổi sort, đổi pagination limit, i18n hóa admin console.

## Docs impact

- `docs/system-architecture.md:212` — một câu: thêm `PATCH /admin/feedback/:id/status` (toggle processed, AdminGuard) + query `status` filter cho `GET /admin/feedback`.
- `docs/system-architecture.md:56` — nửa câu: doc `feedback` thêm `status` (`pending` mặc định, legacy đọc thành `pending`) + `processedAt`.

## Open questions

None — scope đã khóa với user (filter: có) và kongming GO (xem Advice Log).

## Advice Log

### Kongming checkpoint — 2026-08-25 (solution design, pre-plan)

**Verdict: GO** (runtime grok-4.6). Ba claim sai đã sửa trước khi ghi plan:

1. Invalid id là **404** không phải 400 — verify `admin-writing-questions.service.ts:540-543` (`requireObjectId` throws `NotFoundException`).
2. `countDocuments` phải nhận cùng filter với `find` — fake-db test hiện tại bỏ qua filter (`feedback.service.test.ts:128-130`), test mới phải bắt filter của CẢ hai.
3. Pattern mutation + toast: `apps/web/src/app/hooks/use-admin-question-mutations.ts:97-104` (kongming cite sai path `components/`, thật ở `hooks/` — đã verify), không phải `subscription-status-card`.

Rủi ro đã hấp thụ vào constraints/success criteria: PATCH nhầm FeedbackController; dialog stale khi filter làm row biến mất; query `status=""`/`all` → client omit; inbox vượt 200 dòng nếu không tách dialog + helper; list message phải truncate để dialog có giá trị.

## Validation Log

### Verification Results — 2026-08-25 (vibe pipeline gate)
- **Tier:** Light (2 phases)
- **Claims checked:** 12
- **Verified:** 12 | **Failed:** 0 | **Unverified:** 0

Key claims verified (file:line):
1. `requireObjectId` → `NotFoundException` cho invalid id — `apps/api/src/writing-questions/admin-writing-questions.service.ts:540-543` VERIFIED (đúng dòng).
2. `adminFeedbackListQuerySchema`/`adminFeedbackItemSchema` tồn tại — `packages/contracts/src/feedback-contracts.ts:62,68` VERIFIED (chưa có `feedbackStatusSchema` — đúng, là phần thêm mới).
3. Fake-db `countDocuments()` hiện bỏ qua filter — `apps/api/src/feedback/feedback.service.test.ts:128-130` VERIFIED (đúng dòng; risk "green giả" là thật).
4. `AdminController` class-level `@UseGuards(AuthGuard, AdminGuard)` — `apps/api/src/admin/admin.controller.ts:26-27` VERIFIED; chưa có route `feedback/:id` nào (claim "không cần sắp thứ tự route" đúng).
5. `FeedbackController` chỉ `AuthGuard`, chỉ `@Post()` — `apps/api/src/feedback/feedback.controller.ts:15-21` VERIFIED.
6. `listForAdmin(page, limit)` hiện chưa nhận status; `countDocuments({})` + `find({})` — `apps/api/src/feedback/feedback.service.ts:44-54` VERIFIED.
7. `fetchAdminFeedback` — `apps/web/src/app/api-client.ts:678` VERIFIED.
8. `FeedbackContextCell` — `apps/web/src/app/components/feedback-context-cell.tsx:74` VERIFIED; inbox đang dùng (`admin-feedback-inbox.tsx:114`).
9. Toast + invalidate pattern — `apps/web/src/app/hooks/use-admin-question-mutations.ts:100-103` VERIFIED (plan ghi 97-104).
10. Omit pattern filter — `apps/web/src/app/components/admin-questions-list.tsx:42-43` VERIFIED (đúng dòng).
11. Test style reference `apps/web/test/feedback-context.test.ts` tồn tại VERIFIED.
12. `docs/system-architecture.md` anchor `:56` (feedback section) + `:212` (admin API surface) VERIFIED.

Interview: 0 câu hỏi — scope đã khóa với user, open questions None, kongming GO tại design time. Không có decision point mới.

### Whole-Plan Consistency Sweep (validation)
- Files reread: plan.md, phase-01-start.md, phase-02-admin-inbox-ui.md
- Decision deltas checked: 0 (không có thay đổi nào từ validation)
- Reconciled stale references: 0
- Unresolved contradictions: 0

## Red Team Review

### Session — 2026-08-25 (vibe pipeline gate)
**Reviewers:** Security Adversary, Assumption Destroyer (Light tier — Fact Checker verification role)
**Findings:** 12 raw → 9 sau dedupe (1 Critical, 2 High, 6 Medium)

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Dialog snapshot không bao giờ cập nhật sau toggle trong dialog — claim "hiển thị status đã toggle" vô cơ chế; toggle thứ hai ghi no-op; dialog switch không disable (SA-F3 + AD-F1) | Critical | Accept | Phase 2 |
| 2 | Constraint khóa "PATCH trên AdminController" không có test bảo vệ dù repo có precedent guard-wiring test (SA-F2 + AD-F2) | High | Accept | Phase 1 |
| 3 | Sketch `setStatusForAdmin` thiếu `new ObjectId(id)` — driver không cast string → mọi toggle no-match → 404 (SA-F1) | High | Accept | Phase 1 |
| 4 | Deploy-skew mitigation tự mâu thuẫn: Risk nói `?? 'pending'` nhưng Steps hardcode `item.status === 'processed'`; API cũ strip param `status` lặng lẽ → filter sai không lỗi (SA-F4 + AD-F4) | Medium | Accept | Phase 1 + 2 |
| 5 | Filter `$or` không nuốt doc `status: null` (mapper `??` coi là pending nhưng filter loại) + typo `]}` trong constraint (SA-F5) | Medium | Accept (modified) | Phase 1 |
| 6 | Filter Select đặt trong Card chỉ render khi `data` truthy — queryKey đổi làm Card unmount, control biến mất giữa tương tác; repo không dùng placeholderData, convention là control ngoài vùng data-gated (AD-F3) | Medium | Accept | Phase 2 |
| 7 | Toggle dưới filter active có thể đẩy page vượt `totalPages` → empty-state sai "No feedback matches this filter." (AD-F5) | Medium | Accept | Phase 2 |
| 8 | `FeedbackDocument.status` khai báo required trong type trong khi DB legacy thiếu field — type-lie giết chết chính mapper defensive (AD-F6) | Medium | Accept | Phase 1 |
| 9 | Toggle last-write-wins không staleness guard, `processedAt` regenerate khi re-process (SA-F6) | Medium | Reject (code) / Accept (risk note) | Phase 1 Risk |

**Rationale cho Reject #9:** HOLD scope + pattern toggle hiện có của repo (`admin-writing-questions.service.ts:529-537`) cũng là unconditional last-write-wins. Threat model: 2 admin đua trên cùng 1 feedback item — hiếm, hệ quả chỉ là status flip + refresh timestamp, tự phục hồi bằng toggle lại. Thêm CAS `$ne` là hành vi mới không được yêu cầu và mâu thuẫn convention. Ghi nhận thành accepted risk.

**Rationale cho Accept-modified #5:** Locked constraint cấm `$ne`/trạng thái trung gian và khóa ý "pending gồm mọi doc chưa xử lý". Thêm branch `{status: null}` vẫn giữ nguyên intent đó (không thêm trạng thái, không migration) và sửa mâu thuẫn nội bộ mapper-vs-filter. Không đảo ngược quyết định user.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-admin-inbox-ui.md
- Decision deltas checked: 9 (filter $or +null branch; ObjectId conversion tường minh; guard-wiring test mới; dialog snapshot update từ response; normalize helper mọi chỗ đọc status; Select ngoài data-gated area; page clamp; doc type optional; last-write-wins accepted risk)
- Reconciled stale references: 6 (constraint typo `]}`; Steps hardcode `item.status`; Risk `?? 'pending'` vs Steps; dialog "đã cập nhật status" claim giờ có mechanism; FeedbackDocument required; verify lệnh test thêm guard-wiring)
- Unresolved contradictions: 0
