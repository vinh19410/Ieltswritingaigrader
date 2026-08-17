---
title: "Admin questions list submission count"
description: "Hiện số lượt làm bài (essay đã submit) trên danh sách /admin/questions."
status: in-progress
priority: P2
effort: 3h
issue: 214
branch: develop
tags: [feature, admin, frontend, backend, api]
blockedBy: []
blocks: []
created: 2026-08-17
---

# Admin questions list submission count

## Overview

Trang `/admin/questions` thêm cột số lượt làm bài. 1 lượt = 1 document `essays` có `questionId` khớp id câu hỏi. Mở đề không ghi Mongo → không đếm. Custom / essay không `questionId` không đếm. Fail AI vẫn +1 vì row `essays` đã insert lúc submit.

## Scope Challenge

- Existing: `AdminWritingQuestionsService.list` chỉ đọc `writing_questions`. Essay insert tại `grading.service.ts` lúc POST grade (`submittedAt` luôn có).
- Requested: hiện count trên list; chỉ tính bài đã submit.
- Complexity: ~7 files, 0 service mới, 2 phases.
- Selected mode: HOLD SCOPE. Planning mode: fast + `--advice` (kongming GO A).

## Locked decisions (kongming GO, 2026-08-17)

| Quyết định | Chọn |
|---|---|
| 1 lượt | `#essays` where `questionId` = hex id câu hỏi |
| Unique users / chỉ bài chấm xong | Không |
| Query | Sau `find` page: `$match questionId $in` (string) + `$group`; thiếu key = 0 |
| Contract | TẠO MỚI `adminWritingQuestionListItemSchema` = `adminWritingQuestionResponseSchema.extend({ submissionCount })`; repoint `items`; không nhét required vào schema mutation |
| Index | `essays { questionId: 1 }` sparse + background |
| UI | Cột `Attempts` sau Type, `tabular-nums`, hiện `0` |
| Sort/filter/public API/denormalize/backfill | Non-goals |

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|---|---|---|
| File overlap (không block, phải sequence) | `260815-0911-admin-generate-review-ai-surfaces-before-publish` cùng sửa `admin-questions-table.tsx` (badge surface) + `admin-writing-questions.service.ts` (`toResponse`) + `admin-writing-questions-contracts.ts` (thêm flag fields vào response schema) + `api-client.ts`/`use-admin-question-mutations.ts` | todo |

Ordering: 214 cook/merge TRƯỚC; 260815 rebase sau. Schema 214 extend từ response schema tại thời điểm merge — nếu 260815 đã vào trước, extend từ schema mới (flag fields kế thừa tự động qua `.extend`).

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Contract, index, list API](./phase-01-start.md) | Completed |
| 2 | [Admin table column](./phase-02-admin-table-column.md) | Completed |

## Success Criteria

- [ ] List page hiện `submissionCount` đúng: 3 POST grade cùng đề (kể cả 1 fail AI) → 3; đề không essay → 0.
- [ ] Essay không `questionId` không tăng count.
- [ ] Create/update/status response không bắt `submissionCount`.
- [ ] Cột Attempts trên `/admin/questions`; count phản ánh essays tồn tại tại thời điểm fetch (list staleTime 30s — mutation chỉ invalidate lại query, không đổi count).
- [ ] Tests API + contracts xanh.

## Non-goals

- Không đếm mở đề, rewrite, custom/pre-`questionId`.
- Không require `grading_results`. Không unique user. Không counter denormalize.
- Không sort/filter/search theo count. Không public API. Không backfill essay cũ.

## Open questions

None.

## Docs impact

none — admin list column + admin-only list contract. Changelog lúc ship nếu repo yêu cầu.

## Validation Log

### Verification Results (2026-08-17, red-team dual review)
- **Tier:** Light (2 phases → Fact Checker)
- **Claims checked:** 30 (gộp 2 reviewers, dedup)
- **Verified:** 22 | **Failed:** 8 (6 sai lệnh/symbol + 2 omission) | **Unverified:** 0

#### Failures
1. [Fact Checker] Risk mitigation viện dẫn write-path normalization `toHexString()` — KHÔNG tồn tại; `grading.service.ts:82` lưu raw client string (`z.string().optional()` gate) → Finding A
2. [Fact Checker] `adminWritingQuestionListItemSchema` chưa tồn tại để `.extend` — phải tạo mới (`admin-writing-questions-contracts.ts:50-53`)
3. [Fact Checker] Fake DB `$in` matcher ObjectId-only (`admin-writing-questions.service.test.ts:34-37`) — fake aggregate phải so string
4. [Fact Checker] `pnpm --filter web typecheck` sai — package là `@writebuddy/web`
5. [Fact Checker] `pnpm --filter @writebuddy/api test -- <file>` không narrow được — test script là glob list cố định (`apps/api/package.json`)
6. [Fact Checker] Phase 2 typecheck đọc contracts từ `dist` stale — thiếu bước build contracts trước
7. [Fact Checker] Omission: plan không nhắc compound index `{userId, questionId, submittedAt}` (userId-prefix, không phục vụ được `$in` questionId) — thiếu rationale giữ index mới
8. [Fact Checker] Omission: cross-plan overlap thực tế gồm cả service + contracts file (không chỉ table)

## Red Team Review

### Session — 2026-08-17
**Findings:** 12 (sau dedup từ 2 reviewers: Security Adversary + Assumption Destroyer)
**Severity breakdown:** 4 High, 8 Medium — **Accepted: 12, Rejected: 0**

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| A | Write path lưu raw client `questionId` (không normalize; uppercase hex được ObjectId-tolerant reader chấp nhận nhưng string `$in` miss) → undercount âm thầm vĩnh viễn | High | Accept | Phase 1 (normalize tại grade boundary + test) |
| B | Cross-plan dependencies table khai báo overlap hẹp hơn thực tế (260815 cùng sửa service + contracts) | High | Accept | plan.md |
| C | Phase 2 typecheck chạy trên contracts `dist` stale — thiếu build bước | High | Accept | Phase 2 |
| D | `pnpm --filter web` sai tên package `@writebuddy/web` | Medium | Accept | Phase 2 |
| E | Narrow API test command không chạy được (glob list cố định) | Medium | Accept | Phase 1 |
| F | Fake DB `$in` ObjectId-only trap; seed phải là string; mệnh đề `grading_results` trang trí; empty-page criterion mơ hồ | Medium | Accept | Phase 1 |
| G | Thiếu test equivalence write↔count (doc-shape) | Medium | Accept | Phase 1 |
| H | Aggregate error path chưa quyết → quyết định: propagate (fail loud, đồng bộ với list hiện tại không try/catch; không hiển thị 0 giả) | Medium | Accept | Phase 1 |
| I | Thiếu rationale index đơn trường vs compound userId-prefix | Medium | Accept | Phase 1 |
| J | plan.md contract row đọc như extend schema có sẵn | Medium | Accept | plan.md |
| K | Success criterion "invalidate giữ số mới" không liên quan count (mutation không đổi count; staleTime 30s) | Medium | Accept | plan.md + Phase 2 |
| L | Metric pollution: user xác thực có thể inflate count bằng POST grade lặp với questionId nạn nhân — bounded bởi AuthGuard+quota, inherent theo locked decision "1 lượt = 1 essays doc"; ghi nhận, không fix trong scope | High | Accept (document only) | Phase 1 Security Considerations |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-admin-table-column.md
- Decision deltas checked: 12 (bảng trên)
- Reconciled stale references: 5 (risk mitigation giả, filter commands, contract row, cross-plan table, success criterion 4)
- Unresolved contradictions: 0
