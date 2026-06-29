---
title: "Email Capture Landing Page Redesign"
description: "Move email capture from inside-app (dead code) to landing page hero section where unauthenticated visitors actually exist"
status: completed
priority: P2
branch: "develop"
tags: [marketing, lead-capture, refactor]
blockedBy: []
blocks: []
created: "2026-06-16T07:19:01.624Z"
createdBy: "ck:plan"
source: skill
---

# Email Capture Landing Page Redesign

## Overview

Feature `email-leads` hiện tại là dead code vì cả 2 trigger points (`GradingResults`, `QuotaBlockedView`) chỉ tồn tại sau khi user đã đăng nhập — Clerk đã có email. Điều kiện `!isSignedIn` không bao giờ đúng tại 2 điểm đó.

Redesign: xóa dead code, thêm inline email form vào hero section của landing page — nơi duy nhất unauthenticated visitors tồn tại.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Backend source enum update](./phase-01-backend-source-enum-update.md) | Completed |
| 2 | [Frontend dead code cleanup](./phase-02-frontend-dead-code-cleanup.md) | Completed |
| 3 | [Landing page integration + i18n](./phase-03-landing-page-integration-i18n.md) | Completed |

## Key Constraints
- Backend `email-leads` module giữ nguyên, chỉ update Zod source enum
- `use-email-capture.ts` hook giữ nguyên — localStorage logic vẫn đúng
- Landing page đã guard `!isSignedIn` ở route level

## Dependencies

- Supersedes: `plans/260615-1256-email-lead-capture` (completed, dead code)

## Validation Log

### Session 1 — 2026-06-16
**Trigger:** User-requested validation before implementation
**Questions asked:** 3

#### Questions & Answers

1. **[Architecture]** Email form nên đặt ở đâu trong landing page?
   - Options: Dưới CTA chính | Cuối trang (sau features section)
   - **Answer:** Cuối trang (sau features section)
   - **Rationale:** Less aggressive — visitor xem xong features mới thấy form, intent cao hơn

2. **[Scope]** Backend Zod enum: sau khi cleanup, giữ lại bao nhiêu source values?
   - Options: Giữ cả 3 values | Chỉ giữ 'landing_page'
   - **Answer:** Giữ cả 3 values (`post_grading`, `quota_blocked`, `landing_page`)
   - **Rationale:** Dễ reuse nếu có anonymous tier sau này; backward compatible

3. **[Architecture]** 'or' / 'hoặc' divider key nên nằm trong namespace nào?
   - Options: common.json | auth.json
   - **Answer:** common.json
   - **Rationale:** Không cần 'or' divider vì form đặt sau features, không dưới CTA — key này không còn cần thiết

#### Confirmed Decisions
- Form placement: sau features section (không phải dưới CTA hero)
- Enum: giữ tất cả 3 source values
- 'or' divider key: không cần (form placement thay đổi loại bỏ nhu cầu này)

#### Action Items
- [x] Cập nhật phase-03: architecture từ "dưới CTA" → "sau features section"
- [x] Cập nhật phase-03: xóa 'or' divider khỏi implementation steps

#### Impact on Phases
- Phase 3: placement thay đổi → cập nhật architecture diagram và implementation steps

### Verification Results
- **Tier:** Standard
- **Claims checked:** 12
- **Verified:** 12 | **Failed:** 0 | **Unverified:** 0

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03
- Decision deltas checked: 2 (form placement, 'or' divider removal)
- Reconciled stale references: 2 (architecture diagram + implementation steps in phase-03 updated)
- Unresolved contradictions: 0
