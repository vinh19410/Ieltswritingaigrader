---
title: "Issue 71 under-only word count warning"
description: "Chỉ cảnh báo số từ khi bài thiếu min IELTS; ngừng tạo/hiển thị warning over (mới + legacy)."
status: pending
priority: P1
effort: "2h"
tags: [grading, word-count, issue-71, beta]
created: 2026-07-24
issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/71
branch: feat/issue-71-under-only-word-count-warning
route: feature
ship_mode: beta
---

# Issue 71 — Chỉ cảnh báo khi bài viết thiếu số từ

## Overview

User chỉ thấy cảnh báo số từ khi bài **dưới mức tối thiểu IELTS** (Task 1: 150, Task 2: 250). Không cảnh báo khi dài hơn ngưỡng khuyến nghị. Approach C từ brainstorm issue #71: API ngừng tạo `over` + UI/PDF bỏ qua legacy `status=over`; contract giữ union `under|over` để parse history an toàn.

## Source

- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/71
- Brainstorm report: `plans/reports/brainstorm-260723-1959-remove-over-word-count-warning.md`
- Branch: `feat/issue-71-under-only-word-count-warning`
- Base: `develop`
- Mode: beta + ship

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | API: `buildWordCountWarning` chỉ trả `under` khi `count < min` | P1 |
| 2 | Web banner: không render warning `over` | P1 |
| 3 | PDF export model: không xuất message `over` | P1 |
| 4 | Contract: giữ `status: under \| over` (không breaking history parse) | P1 |
| 5 | TDD + focused tests xanh | P1 |

## Non-goals

- Không sửa grading prompt / band descriptors
- Không migrate MongoDB records cũ
- Không thêm max submit validation
- Không đổi word count của improved essay
- Không thu hẹp enum contract trong scope này

## Architecture Decision

```
New grading:
  wordCount < min  → attach wordCountWarning { status: 'under', min, count, messageVi }
  wordCount >= min → omit wordCountWarning (kể cả khi > max khuyến nghị)

Legacy grading (stored over):
  Contract parse: OK (status over still valid)
  UI banner: skip render when status !== 'under'
  PDF model: only export message when status === 'under'
```

Giữ `WORD_COUNT_THRESHOLDS.max` optional unused, hoặc bỏ `max` khỏi threshold nếu không còn reference — prefer **giữ max trong constant nhưng không dùng trong warning path** để tránh churn; có thể bỏ field `max` khỏi return type path.

## Phases

| # | Phase | Status | Dependencies |
|---|-------|--------|--------------|
| 1 | [API under-only warning + tests](./phase-01-api-under-only-warning-tests.md) | Pending | — |
| 2 | [Web under-only presentation + tests](./phase-02-web-under-only-presentation-tests.md) | Pending | Phase 1 |
| 3 | [Focused verification](./phase-03-focused-verification.md) | Pending | Phase 1–2 |

## Success Criteria

- [ ] Task 1, 149 từ: warning `under`, min=150
- [ ] Task 1, ≥150 (gồm 221+): không warning user-facing / không field trên response mới
- [ ] Task 2, 249 từ: warning `under`, min=250
- [ ] Task 2, ≥250 (gồm 341+): không warning user-facing
- [ ] Legacy `status=over`: không banner, không PDF warning text
- [ ] Legacy `status=under`: banner + PDF vẫn đúng
- [ ] Word count vẫn hiển thị
- [ ] Contract history parse không breaking
- [ ] Focused API + web tests pass; typecheck packages liên quan pass

## Risks

| Risk | Mitigation |
|------|------------|
| Chỉ sửa API → legacy still shows over | Phase 2 filters UI + PDF |
| Thu hẹp contract enum → parse fail | Keep `over` in zod enum |
| Dead i18n over keys | Remove or leave unused; prefer remove if no refs |

## Implementation route

- Route: **feature** via `/ak:cook --tdd --auto`
- Ship: `/ak:ship beta` then merge + CI watch

## Validation Log

### Verification Results
- Claims checked: 8
- Verified: 8 | Failed: 0 | Unverified: 0
- Tier: Standard (3 phases)
- Evidence:
  - `apps/api/src/grading/word-count-warning.ts:9-41` — min/max thresholds + creates `over`
  - `apps/api/src/grading/word-count-warning.test.ts:25-46` — expects `over` for 221/341
  - `apps/api/src/grading/grading.service.ts:192-207` — attaches warning to result
  - `packages/contracts/src/grading-contracts.ts:155-161` — status enum under|over
  - `apps/web/.../grading-word-count-warning-banner.tsx:12-37` — over UI branch
  - `apps/web/.../GradingResults.tsx:117-119` — renders any warning
  - `apps/web/.../grading-result-pdf-export-model.ts:144` — exports any messageVi
  - `apps/web/.../grading-result-pdf-export-model.test.ts:59-65` — fixture uses status over

### Decisions (from issue #71 brainstorm — locked)
- Approach C accepted: API stop creating over + presentation filter for legacy over
- Keep contract union including `over`
- No DB migration
- No max submit block

### Whole-Plan Consistency Sweep
- No unresolved contradictions
- Terminology consistent: under-only user-facing warning
- Files/symbols match live code

## Red Team Review

| Sev | Finding | Disposition | Rationale |
|-----|---------|-------------|-----------|
| Med | GradingResults still passes any warning to banner | Accept (in plan) | Phase 2 filters at call-site OR banner early-return |
| Med | PDF uses messageVi without status check | Accept (in plan) | Phase 2: only export when status==='under' |
| Low | max thresholds become dead after API change | Reject | Keep constants for docs/future; optional cleanup not required |
| Low | i18n over keys orphaned | Accept (optional) | Remove keys if unused after banner simplification |
| Crit | Contract enum removal would break history | Reject as change | Plan explicitly keeps over in schema |

### Whole-Plan Consistency Sweep
- Accepted findings already reflected in phase 2 steps
- Zero unresolved contradictions

## Cook readiness

Ready for `/ak:cook --tdd --auto` after vibe labels issue `in progress`.

<!-- slug: issue-71-under-only-word-count-warning -->
