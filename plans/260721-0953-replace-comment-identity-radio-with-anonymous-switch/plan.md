---
title: "Thay bộ chọn danh tính bình luận bằng switch ẩn danh"
description: "Thay hai radio card bằng một switch ẩn danh có ngữ nghĩa truy cập, giữ nguyên contract và payload danh tính."
status: pending
priority: P2
effort: "2h"
issue: 38
branch: develop
tags: [frontend, accessibility, refactor]
blockedBy: []
blocks: []
created: 2026-07-21
---

# Thay bộ chọn danh tính bình luận bằng switch ẩn danh

## Overview

Thay hai radio option cards bằng một switch “Bình luận ẩn danh”. Switch ON gửi `anonymous`; OFF gửi `public`. Giữ mặc định ON, mutation/API/backend và `ShareCommentIdentityMode` hiện tại.

## Scope

- Chỉ đổi UI cục bộ trong `SharedCommentsSection`; tái sử dụng `Switch`, `Label`, theme token hiện có.
- Gỡ `RadioGroup`/`RadioGroupItem`; không thêm dependency hay React test harness.
- Giữ mutation `{ content, identityMode }`, contract `'anonymous' | 'public'`, API và backend.
- Giữ copy `identityAnonymous`; chỉ xóa `identityPublic` khỏi hai locale nếu kiểm tra cuối xác nhận key không còn dùng.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Triển khai switch ẩn danh cục bộ](./phase-01-start.md) | Pending |
| 2 | [Kiểm tra tương tác switch và hành vi danh tính](./phase-02-validate-switch-interaction-and-comment-identity-behavior.md) | Pending |

## Dependencies

- Wrapper `Switch`, `Label` dựa trên Radix đã có.
- GitHub issue [#38](https://github.com/vinh19410/Ieltswritingaigrader/issues/38) theo dõi review và handoff triển khai.
- Issue #34 / plan radio-control đã hoàn tất chỉ là bối cảnh UI bị thay thế; không tạo dependency chặn.

## Success Criteria

- [ ] Bộ chọn là một switch có label, vùng click/touch gần toàn hàng khi hợp lý.
- [ ] Trạng thái đầu là ON và giữ `identityMode = "anonymous"`.
- [ ] ON gửi `anonymous`; OFF gửi `public` qua mutation/API/contract/backend không đổi.
- [ ] Ngữ nghĩa switch hoạt động với bàn phím/screen reader trong light/dark, narrow/desktop.
- [ ] Web typecheck và production build đạt.
- [ ] Không thêm test dependency; chỉ xóa copy `identityPublic` sau xác nhận toàn repo không còn dùng.

## Docs Impact

None. Chỉ đổi control UI nội bộ; không đổi setup, kiến trúc, command hay public contract.

## Unresolved Questions

None.

## Validation Log

### Verification Results
- Claims checked: 8
- Verified: 8 | Failed: 0 | Unverified: 0
- Tier: Light
- Evidence:
  - `apps/web/src/app/components/shared-comments-section.tsx:19` defaults `identityMode` to `"anonymous"`.
  - Same file `:30` mutation sends `{ content, identityMode }` unchanged.
  - Same file `:67-92` current UI is two-card `RadioGroup`/`RadioGroupItem`.
  - `apps/web/src/app/components/ui/switch.tsx` exists (Radix switch primitive).
  - `apps/web/src/app/components/share-submission-dialog.tsx:85-95` is the local Label+Switch pattern to mirror.
  - `packages/contracts/src/shared-submission-contracts.ts` keeps `anonymous | public`.
  - `identityPublic` consumers today: selector label + `en`/`vi` locale keys only.
  - Plan scope matches issue #38 acceptance criteria; Open Questions remain None.

### Validation decisions
- Proceed with ON=`anonymous`, OFF=`public`, default ON.
- Reuse existing `Switch`/`Label`; no new deps or automated UI harness.
- Delete `identityPublic` only after post-edit zero-consumer search.

## Red Team Review

| Severity | Finding | Disposition | Rationale |
|----------|---------|-------------|-----------|
| High | Inverted mapping could public identity by default | Reject | Plan requires explicit `checked={identityMode === "anonymous"}` and phase-2 payload checks. |
| Medium | Parent click handlers double-toggle switch | Reject | Plan forbids parent onClick; uses Label `htmlFor` only. |
| Medium | Premature `identityPublic` delete breaks other surfaces | Reject | Plan gates delete on whole-repo search after edit. |
| Low | Manual a11y pass may miss AT differences | Accept (note) | Phase 2 already requires keyboard + accessibility-tree evidence; no plan change. |

### Whole-Plan Consistency Sweep
- No stale API/contract/backend change claims.
- Phase 1/2 files agree on mapping, scope, and validation gates.
- Unresolved contradictions: none.

<!-- slug: replace-comment-identity-radio-with-anonymous-switch -->
