---
title: Show iPad collocation right frame at lg
date: 2026-08-16
summary: "Hạ breakpoint collocation xl→lg 1024; helper+tests; ship beta #204"
---

# Show iPad collocation right frame at lg

## What happened

Issue #204: submit iPad Mini/Air/Pro landscape mất frame Collocations. Root cause không mơ hồ — `EssaySubmission.tsx` mount writing guide ở `isLg` (`min-width: 1024px`) nhưng collocation ở `isXl && !isCustomQuestion` (`min-width: 1280px`). DeviceGuard đã cho iPad landscape vào app. Mini 5 = 1024, Mini 6 = 1133, Air 11 = 1180, Pro 11 = 1194 — tất cả chết dưới 1280. Chỉ Pro 13" (1366) thấy 3 cột. Submit là `/_fullscreen` nên 1024 ≈ full CSS width. Học sinh iPad Air mở guide trái, khung phải trống, tưởng feature chưa ship.

Implement: extract `getEssaySubmissionLayout` (`essay-submission-layout.ts`), `showGuide = width >= 1024`, `showCollocations = showGuide && !isCustomQuestion`, sizes 22/56/22 | 22/78 | 100. Wire `EssaySubmission` một object `layout` với `width: isLg ? 1024 : 1023` — xóa `isXl`. Test matrix 10 viewport × official/custom + invariant sum + source-read `does not leave isXl or a 1280 media query`. Docs: đúng 1 dòng `design-guidelines.md:41`.

The frustrating part: đây là bug một breakpoint đội lốt layout project. Gần ship bằng cách flip `isXl` → `isLg` rồi quên đổi size — Kongming chỉ ra 22+78+22=122. Một `layout` object giết class lỗi đó.

## Decision

HOLD SCOPE. Kongming GO A. Giữ `isCustomQuestion` (`!selectedQuestion || id === 'custom'`). Giữ 22/56/22 đến khi QA Mini chứng minh editor không gõ nổi — fallback 18/64/18, không ẩn guide. Không AuthGuard. Không đổi GET gen-on-miss. Không ẩn collo trên Full Test Task 2 retry (`/submit?fullTestTask2Retry` cố ý dùng `EssaySubmission`). Red-team 16 findings / 8 unique: chấp nhận 4 wording/test-gate; reject 12 (AuthGuard, đổi predicate `fallback-*`, hide retry collo, Mini Safari bắt buộc, FAB move). Skip `package.json` version bump — repo bump ở release commit, không ở feature PR.

Rejected: UA-sniff, sửa DeviceGuard, đụng Full Test exam pane, prefetch sớm, hạ `minSize` 15/40/15 trước QA.

## Evidence

- Layout unit: 12/12, 111ms, helper 100% line/branch.
- `@writebuddy/web test`: **157/157**, 2.6s, 0 fail.
- `pnpm --filter @writebuddy/web typecheck`: tsc `--noEmit` exit 0.
- Review implementation: score 9.6, **critical_count: 0**, AUTO-APPROVE. Grep `EssaySubmission.tsx`: 0 `isXl`, 0 `min-width: 1280px`.
- Live Clerk QA blocked: Playwright `localhost:9010` redirect `sign-in`; storage `.playwright/auth` hết hạn. Layout khóa bằng unit + source-read, không bằng mắt trên Mini Safari.

## Next steps

1. Owner: mở beta PR `feat/204-ipad-collocation-right-frame` → `develop` (issue #204), không bump version.
2. Owner: `/ak:review-pr`, merge khi CI xanh.
3. Watch CI trên PR. Follow-up ratio chỉ nếu Mini thật không viết nổi — không rollback breakpoint.
4. Optional sau merge: QA tay Chrome 1024 / 1180 khi Clerk storage sống lại.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
