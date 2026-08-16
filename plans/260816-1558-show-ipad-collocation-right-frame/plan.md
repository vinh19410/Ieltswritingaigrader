---
title: "Show iPad collocation right frame"
description: "Hiện panel collocation bên phải trên iPad Mini/Air/Pro landscape fullscreen ≥1024 bằng breakpoint lg 1024, cùng rule với writing guide."
status: completed
priority: P1
effort: 3h
issue: 204
branch: develop
tags: [bugfix, frontend, ux]
blockedBy: []
blocks: []
created: 2026-08-16
---

# Show iPad collocation right frame

## Overview

Submit fullscreen đã cho iPad landscape vào app, nhưng frame collocation phải khóa `xl` 1280. Mini / Air / Pro 11" (~1024–1194 CSS px) thấy guide trái, mất frame phải. Chỉ Pro 13" (1366) đủ 1280. Hạ collocation xuống `lg` 1024, giữ 3 cột guide | editor | collocations, custom vẫn ẩn, không đụng Full Test / DeviceGuard.

Kongming GO approach A (2026-08-16). Mode: FAST. Scope: HOLD.

## Cross-Plan Dependencies

Không block / không bị block. Prewarm learning-content không overlap UI. Plan cũ replace vocabulary→collocation đã ship hành vi panel; plan này chỉ đổi breakpoint hiện panel.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Official question trên iPad Mini/Air/Pro landscape **fullscreen ≥1024** hiện frame collocation phải | P1 |
| 2 | Custom question vẫn ẩn collocation (không đổi product) | P1 |
| 3 | `defaultSize` 3 cột luôn cộng 100; xóa `isXl` | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Align layout helper + EssaySubmission](./phase-01-start.md) | Completed |
| 2 | [Tests, docs, iPad QA](./phase-02-tests-docs-and-ipad-qa.md) | Completed |

## Decision

`showGuide = width >= 1024`. `showCollocations = width >= 1024 && !isCustomQuestion`. `editorDefaultSize = cả 2 panel ? 56 : guide ? 78 : 100`. Extract `getEssaySubmissionLayout` (pattern `getProductDeviceGuardState`). Một `useMediaQuery("(min-width: 1024px)")`. Không UA-sniff. Không ẩn guide. Không sửa DeviceGuard. Ratio 22/56/22 giữ nguyên cho đến khi QA Mini chứng minh editor không viết nổi.

## Acceptance Criteria

- [x] Width 1024 / 1133 / 1180 / 1194 / 1366 + official question: 3 cột, panel `#collocations` mount
- [x] Cùng width + custom: guide + editor, không collocation
- [x] Width < 1024: chỉ editor
- [x] Full Test **exam pane** không có panel collocation (retry Task 2 trên `/submit` vẫn dùng `EssaySubmission` — cùng rule submit, không thêm flag ẩn)
- [x] `isXl` / `min-width: 1280px` biến khỏi `EssaySubmission.tsx` (không grep cả `apps/web` — test file có thể nhắc tên cũ)
- [x] Helper test cover Mini/Air/Pro × standard vs custom
- [x] Cook cả 2 phase trong một run / một PR — không merge phase 1 trần

## Out of Scope

- Custom question hiện fallback generic
- Full Test exam pane
- ProductDeviceGuard / portrait rotate / phone block
- Prefetch collocation sớm hơn mount panel
- Đổi `minSize` 15/40/15 trước QA
- Android tablet landscape 768–1023
- Auth / cache-only GET / prefetch / đổi predicate `isCustomQuestion`
- Ẩn collocation trên Full Test Task 2 retry (`/submit?fullTestTask2Retry`)

## Docs impact

minor — 1 dòng `docs/design-guidelines.md` (submit official = 3 cột từ `lg`).

## Reports

- [Analysis + kongming](./reports/analysis-ipad-collocation-layout.md)

## Next

`/ak:cook /Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-204-ipad-collocation-right-frame/plans/260816-1558-show-ipad-collocation-right-frame/plan.md`

<!-- slug: show-ipad-collocation-right-frame -->

## Validation Log

### Session 1 — 2026-08-16
**Trigger:** `/ak:vibe --ship --beta --advice` issue #204 — reuse existing plan, run validate gate
**Questions asked:** 0

#### Verification Results
- **Tier:** Light (2 phases → Fact Checker only, 5 claims/phase)
- **Claims checked:** 10
- **Verified:** 10 | **Failed:** 0 | **Unverified:** 0

| Claim | Result |
|-------|--------|
| `EssaySubmission.tsx` `isLg` 1024 / `isXl` 1280 | VERIFIED `apps/web/src/app/components/EssaySubmission.tsx:100-101` |
| `editorDefaultSize` 56/78/100 | VERIFIED `:293` |
| Collocation gate `isXl && !isCustomQuestion` | VERIFIED `:437-440` |
| Guide panel `isLg` defaultSize 22 | VERIFIED `:322-324` |
| `isCustomQuestion` = missing or id `custom` | VERIFIED `:144` |
| `getProductDeviceGuardState` helper pattern | VERIFIED `apps/web/src/app/components/product-device-guard.tsx:8-21` |
| Device-guard test pattern (node:test + source-read) | VERIFIED `apps/web/test/product-device-guard.test.ts:1-40` |
| `collocationSuggestionsQueryOptions` disables custom/fallback | VERIFIED `apps/web/src/app/server-state-query-options.ts:208-210` |
| `useMediaQuery` SSR init reads `window.matchMedia` | VERIFIED `apps/web/src/app/hooks/use-media-query.ts:3-6` |
| design-guidelines DeviceGuard line 40 / grading `lg` line 41 | VERIFIED `docs/design-guidelines.md:39-41` |
| Full Test exam pane không render `EssaySubmission` | VERIFIED `apps/web/src/app/components/full-test-session.tsx` (chỉ import payload type) |

#### Questions & Answers
Không hỏi thêm. Mọi quyết định load-bearing đã khóa bởi issue #204 + plan Decision + Kongming GO A + lệnh vibe cook/ship. Không có FAILED claim.

#### Confirmed Decisions
- Breakpoint collocation = `lg` 1024, cùng guide
- Custom vẫn ẩn collocation
- Không sửa DeviceGuard / Full Test exam pane
- Ratio 22/56/22 giữ đến khi QA Mini fail
- Cook 2 phase / 1 PR
- `isXl` chỉ cần biến khỏi `EssaySubmission.tsx`

#### Action Items
- None

#### Impact on Phases
- Phase 1/2: không đổi

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-tests-docs-and-ipad-qa.md
- Decision deltas checked: 0 (validate không đổi quyết định)
- Reconciled stale references: 1 (cook path → worktree)
- Unresolved contradictions: 0
- Docs line-number correction (red-team): DeviceGuard = `docs/design-guidelines.md:39`; grading `lg` = `:40`; spacing = `:41`

## Red Team Review

### Session — 2026-08-16
**Findings:** 16 collected / 8 unique after dedupe (2 Critical, 3 High, 3 Medium)
**Accepted:** 4 wording/test-gate (không đổi product/API)
**Rejected:** 12 (scope creep, existing architecture, hoặc đảo quyết định user #204)

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Public GET gen-on-miss / đòi AuthGuard trước cook | Critical | Reject | — |
| 2 | “Prewarm đã có” sai với production | Critical | Accept (wording) | Phase 1+2 risk |
| 3 | AC Full Test vs retry `/submit` | Critical | Accept (AC wording) | plan.md AC |
| 4 | `isCustomQuestion` ≠ `fallback-*` query gate | High | Reject | — |
| 5 | Validation/docs line numbers sai | High | Accept | Phase 2 + validation |
| 6 | Source-read `isXl` optional | High | Accept | Phase 2 |
| 7 | Goal “mọi iPad” vs Split View <1024 | Medium | Accept (Goal wording) | plan.md Goal 1 |
| 8 | FAB / Mini Safari / schema / stampede / hide retry collo | Medium | Reject | — |

**Reject rationale (user decisions + threat model):**
- Endpoint GET gen-on-miss **đã** public và **đã** fire khi panel mount ở `xl`. Plan chỉ hạ breakpoint. AuthGuard / cache-only GET / schema max / distributed lock = feature mới, đảo “không đụng API” và out-of-scope prefetch.
- `isCustomQuestion` là gate **hiện tại** (`EssaySubmission.tsx:144,437`). Đổi sang `canFetchSampleEssay` = đổi product cho `fallback-*` — user giữ custom ẩn, không đổi predicate.
- Retry Task 2 đã render `EssaySubmission` (`submit.$questionId.tsx:161-167`). Ẩn collo trên retry = hành vi mới so với desktop `xl`. User: không đụng Full Test exam pane.
- Mini Safari bắt buộc / FAB move = thêm scope. Plan: QA Chrome đủ.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-start.md, phase-02-tests-docs-and-ipad-qa.md
- Decision deltas checked: 4 (AC Full Test exam-pane; Goal ≥1024 fullscreen; docs line 39/40; source-read bắt buộc; risk prewarm)
- Reconciled stale references: pending phase-file edits in same turn
- Unresolved contradictions: 0
