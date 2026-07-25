---
title: "Grading loading single label"
description: "Loading chấm điểm chỉ hiện một câu: bài đang gửi giáo viên + đừng tắt màn hình."
status: pending
priority: P2
effort: "30m"
issue: 87
branch: "fix/grading-loading-single-label"
tags: [frontend, i18n, grading, ux]
blockedBy: []
blocks: []
created: 2026-07-25
mode: fast
scope: reduction
---

# Grading loading single label

## Overview

Đổi mọi overlay loading khi chấm điểm để **chỉ** hiển thị một câu (VI):

> Bài viết đang được gửi đến giáo viên. Vui lòng không tắt màn hình hoặc đóng trang.

EN giữ đối ứng hiện có: `Your essay is being sent to your teacher. Please keep this screen open.`

## Current state (verified)

| Surface | Behavior hôm nay | Gap |
|---------|------------------|-----|
| `GradingInProgressOverlay` (essay / custom / questions) | Đã chỉ render `t("gradingInProgressHint")` — đúng copy VI | Không cần đổi copy overlay |
| `full-test-session.tsx` khi `isSubmitting` | **Hai dòng**: `gradingFullTest` + `gradingFullTestHint` (hint khác: "1-2 phút…") | **Phải thống nhất** thành một label giống overlay |
| Nút submit (`gradingInProgress`, `customQuestion.gradingCta`) | Label ngắn trên button, không phải overlay | **Out of scope** (không phải loading overlay) |

Prior completed: `plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email` (Phase 1) — teacher framing đã ship; plan này là follow-up thu hẹp copy loading.

Cross-plan: không blockedBy / blocks. Active store plans khác (admin users, server PDF) không overlap file ownership.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Full Test loading overlay chỉ còn 1 câu = `submission.gradingInProgressHint` (VI/EN) | P1 |
| 2 | Cập nhật test copy/assertions cho single-label loading | P1 |
| 3 | Dọn i18n Full Test keys chết nếu không còn reference UI | P2 |

## Non-goals

- Đổi CTA nút "Chấm điểm" / `gradingInProgress` ngắn trên button
- Đổi marketing/de-AI copy ngoài loading overlay
- Thêm focus trap / redesign overlay visual

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Unify grading loading to single label](./phase-01-unify-grading-loading-label.md) | Pending |

## Decisions (locked)

| Topic | Decision |
|-------|----------|
| Canonical copy source | `submission.json` → `gradingInProgressHint` (VI + EN) |
| Full Test implementation | Reuse `GradingInProgressOverlay` thay vì dual-line custom markup |
| Dead keys | Remove or stop asserting `fullTest.session.gradingTask1/2/FullTest/Hint` nếu UI không còn dùng |
| Button labels | Giữ nguyên |

## Success Criteria

- [ ] Khi đang chấm (essay + Full Test), overlay chỉ hiện đúng một câu VI trên
- [ ] EN overlay dùng `gradingInProgressHint` EN hiện có
- [ ] `pnpm --filter @writebuddy/web test` (hoặc test file liên quan) pass
- [ ] Không còn dual-line loading copy trong `full-test-session.tsx`

## Implementation option

`/ak:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260725-2033-grading-loading-single-label/plan.md`

<!-- slug: grading-loading-single-label -->
