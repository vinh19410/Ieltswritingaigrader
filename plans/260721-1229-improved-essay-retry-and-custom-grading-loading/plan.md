---
title: "Retry bài viết cải thiện và loading toàn trang cho đề custom"
description: "Giới hạn retry phần Bài viết cải thiện còn một lần và dùng overlay chấm bài toàn trang cho luồng đề custom."
status: completed
priority: P2
effort: "4h"
branch: "develop"
issue: 46
tags: [bugfix, frontend, ux, grading]
blockedBy: []
blocks: []
created: 2026-07-21
mode: fast
---

# Retry bài viết cải thiện và loading toàn trang cho đề custom

## Overview

Sửa hai hành vi frontend trong luồng chấm bài: phần **Bài viết cải thiện** được phép retry thủ công đúng một lần sau lỗi; màn hình đề custom hiển thị overlay loading chặn toàn trang trong lúc grading thay vì chỉ đổi trạng thái nút.

Phạm vi chỉ frontend. Giữ nguyên API, contract, quota, payload và redirect thành công.

## Scope Challenge

- Existing: React Query đã `retry: false`; rewrite đang có nút retry thủ công nhưng không giới hạn. `EssaySubmission` đã có overlay grading, còn custom tab chỉ truyền `isGrading` vào nút.
- Minimum: dùng lại markup overlay hiện có; thêm trạng thái retry đã tiêu thụ; không thêm service/API.
- Complexity: 6 file ảnh hưởng (1 component mới), 2 phase, không thêm dependency.
- Mode: HOLD SCOPE + fast mode.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Rewrite lỗi lần đầu có đúng một nút retry; retry đang chạy có loading; lỗi lần hai là terminal | P2 |
| 2 | Custom grading phủ toàn viewport, khóa thao tác, vẫn redirect/error như hiện tại | P2 |

## Phases

| # | Phase | Status | File |
|---|-------|--------|------|
| 1 | [Single retry cho Bài viết cải thiện](./phase-01-improved-essay-single-retry.md) | Completed | `phase-01-improved-essay-single-retry.md` |
| 2 | [Overlay custom và verification](./phase-02-custom-grading-full-page-loading-and-verification.md) | Completed | `phase-02-custom-grading-full-page-loading-and-verification.md` |

## Cross-Plan Dependencies

Không có dependency blocking. Các plan grading/results cũ có thể liệt kê cùng component nhưng source hiện tại đã có behavior mới hơn; plan này chỉ bổ sung retry/loading và không sửa scope API/results layout.

## Success Criteria

- [ ] Rewrite request không tự retry; lỗi lần đầu cho phép đúng một retry thủ công.
- [ ] Trong retry hiển thị spinner/loading, ẩn nút và không có refetch tự động ngoài hành động người dùng.
- [ ] Lỗi lần hai không còn nút retry; retry thành công render rewrite hiện tại.
- [ ] Custom textarea và upload file đều hiển thị overlay cố định toàn viewport trong lúc grading.
- [ ] `pnpm --filter @writebuddy/web typecheck`, build và focused tests pass.

## Out of Scope

- Không đổi `POST /grading`, `POST /grading/:submissionId/rewrite`, contract, quota hoặc backend retry.
- Không thêm retry cho Full Test hoặc các API khác.
- Không cập nhật docs evergreen; đây là thay đổi trạng thái UI nội bộ, không đổi setup/public contract/architecture.

## Open Questions

None.

## Validation Log

### Verification Results — 2026-07-21 (vibe autonomous)
- Claims checked: 12
- Verified: 10 | Failed: 2 | Unverified: 0
- Tier: Light
- Failures:
  - Global RQ is not `retry: false` (queries default `retry: 1`); only rewrite query overrides — document keep override.
  - `refetchOnWindowFocus` already false globally; real remount gap is `retryOnMount` (see red-team).
- Decisions (accepted without interview — issue #46 + ready-to-review plan + vibe --ship --beta):
  1. Retry budget = max 2 attempts total (initial + 1 manual), tracked via React Query `failureCount`/cache + sync ref, not remount-reset local-only state.
  2. Content from display model stays visible when present; request chrome (spinner/error/retry) is exclusive.
  3. Overlay NFR = pointer block + form disable (match EssaySubmission); no inert/focus trap.
  4. Backend quota/cost stays out of scope; UI enforces single manual retry only.

### Whole-Plan Consistency Sweep
- No unresolved contradictions after red-team application.
- Relative paths preferred; cook path is worktree plan.

## Red Team Review

### Session — 2026-07-21
**Findings:** 10 unique after dedupe (4 accepted, 6 rejected or out-of-scope)
**Severity breakdown:** 2 Critical-class, 4 High-class, rest Medium (pre-adjudication)

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | remount auto-fetch needs `retryOnMount: false` | Critical | Accept | Phase 1 |
| 2 | retryConsumed must survive remount via RQ failureCount/cache | Critical | Accept | Phase 1 |
| 3 | loading chrome exclusive; keep cached content | High | Accept | Phase 1 |
| 4 | double-click needs sync ref + disable | High | Accept | Phase 1 |
| 5 | keyboard fully locked overclaim | High | Accept (lower NFR) | Phase 2 |
| 6 | rewrite quota cost=1 abuse | Critical | Reject | Out of scope backend |
| 7 | grading double-submit before isPending | High | Accept (small guard) | Phase 2 |
| 8 | global retry:1 vs query override | Medium | Accept (doc only) | Phase 1 |
| 9 | phase 2 missing unit test for overlay classes | Medium | Accept | Phase 2 |
| 10 | absolute main-repo paths | Medium | Accept | plan paths |

### Whole-Plan Consistency Sweep
- Zero unresolved contradictions. Ready for cook.

<!-- slug: improved-essay-retry-and-custom-grading-loading -->
