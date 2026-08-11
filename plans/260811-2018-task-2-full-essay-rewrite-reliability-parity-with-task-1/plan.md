---
title: "Task 2 full essay rewrite reliability parity with Task 1"
description: >-
  Task 2 results / detail / share thiếu hoặc fail phần "So sánh & Cải thiện"
  (full essay rewrite) dù path UI chung với Task 1. Diagnose failureCode trước,
  rồi fix generation reliability (repair mapper + prompt tension + data-driven
  gate soften). Không re-plan alignment #141; không port severity Task 1.
status: completed
priority: P1
effort: "1.5-3d"
tags: [grading, task2, rewrite, reliability, api, web]
created: 2026-08-11
branch: develop
blockedBy: []
blocks: []
relatedPlans:
  - 260808-1119-task2-rewrite-dua-vao-phan-da-sua-va-sentence-bam-logic
notes: >-
  Plan 260808 alignment đã ship (commit 0f8d20e3 / PR #142 / issue #141).
  Status plan cũ vẫn pending trong index — không blockedBy; cook không làm lại.
---

# Task 2 full essay rewrite reliability parity with Task 1

## Overview

Học viên chấm **Task 2 lẻ** (và mở lại detail/history/share) **không thấy bài viết cải thiện ổn định** như Task 1. UI path **chung** (`GradingFullEssayRewriteSection`) — không có nhánh ẩn Task 2. Triệu chứng gần chắc là **`POST /grading/:submissionId/rewrite` fail / không persist cache** cho Task 2, nên results hiện error, detail re-fetch fail, share (chỉ cache) rỗng.

**Outcome:** Task 2 full essay rewrite (prose 4 đoạn + 10 collocations + upgraded bands) generate và cache ổn định; results + submission detail/history hiển thị như Task 1; share hiện cache khi đã generate thành công.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Đo được failure distribution Task 2 vs Task 1 (`failureCode` + structure issue codes) | P1 |
| 2 | Tăng end-to-end success rate rewrite Task 2 (generate → persist → replay) | P1 |
| 3 | Results + detail/history hiện section "So sánh & Cải thiện" khi generate OK; share hiện cache | P1 |
| 4 | Không regress Task 1 rewrite; không partial collocation cache / re-bill loop | P1 |

## Non-goals

- Port Task 1 severity taxonomy / enforced error rewrite (#95) sang Task 2.
- Re-implement alignment sentenceCorrections↔logicAnalysis (#141 / plan `260808-1119`) — **đã ship**.
- Fake / deterministic full-essay post-process để “ép” pass gate.
- Soften collocation hard-gate (đúng 10 phrase verbatim) hay partial cache.
- Shared viewer regenerate rewrite (giữ contract: strip `submissionId`, chỉ cache).
- Full Test session pairing (user xác nhận Task 2 lẻ + detail/share).

## Context đã xác minh (code)

| Fact | Evidence |
|------|----------|
| UI mount chung cả 2 task | `apps/web/src/app/components/GradingResults.tsx` → `GradingFullEssayRewriteSection` |
| Fetch khi có `submissionId` + cache incomplete | `grading-full-essay-rewrite-section.tsx` + `shouldFetchRewrite` |
| Detail inject `submissionId` + replayable cache | `apps/api/src/submissions/submission-query-helpers.ts` |
| Share strip `submissionId`, chỉ cache | shared contracts + admin strip helper pattern |
| Task 2 structure chặt hơn Task 1 | `ielts-writing-structure-validator.ts`: max 300; body 4–7; gen floor 210 vs Task1 max null / floor 145 |
| 1 initial + 1 repair rồi 500 | `validated-writing-generation.ts` |
| Collocation hard-gate | `grading-generated-rewrite-response.ts` — reject nếu missing phrases |
| `failureCode` đã log | `empty_response`, `invalid_json`, `schema_invalid`, `role_mismatch`, `visible_heading`, `invalid_paragraph_content`, `framework_structure`, `collocation_mismatch`, `timeout`, `provider` |
| Rewrite model | `OPENAI_MODEL` only (`grading-rewrite.service.ts`) — không dùng `OPENAI_MODEL_TASK1` |
| Repair mapper yếu | `parseGeneratedRewriteResponse` trả reason string `"Rewrite response framework invalid: word_over_max,..."`; `describeWritingStructureRepairs` switch bare codes → rơi `default` generic |
| Prompt tension Task 2 | body framework 2 idea × (expl→example→effect) + alignment block + 250–300 words + body ≤7 sentences dễ conflict |

## Hypothesis (primary axis — chưa proven cho đến Phase 1)

Task 2 fail generation nhiều hơn Task 1 vì (a) gate structure chặt + (b) prompt ceiling tension + (c) repair instruction không map đúng structure codes → 1 repair không cứu được → không persist → UI error / share rỗng.

**Stop rule Phase 1:** top failure mode ≥ ~50% fail Task 2 → fix mode đó trước. Sparse logs → ship repair-mapper + prompt recenter trước, đo lại, rồi mới nới gen-mode gate.

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [Diagnose Task 2 rewrite failure modes](./phase-01-start.md) | Pending | — |
| 2 | [Fix Task 2 rewrite generation reliability](./phase-02-fix-task-2-rewrite-generation-reliability.md) | Pending | 1 |
| 3 | [UI parity results / detail / share (thin)](./phase-03-ui-parity-results-detail-share.md) | Pending | 2 |
| 4 | [Tests, monitoring, acceptance](./phase-04-tests-monitoring-and-acceptance.md) | Pending | 2, 3 |

## Success Criteria

- [ ] Phase 1 bảng: `failureCode` × task (join `essays.task`) + top structure issue codes.
- [ ] Task 2 rewrite e2e success (generate persist) ≥ **80%** trên ≥10 live/staging attempts **hoặc** residual fail có `failureCode` hiểu được (không silent empty).
- [ ] Top pre-fix Task 2 `failureCode` giảm ≥ **50%** so baseline Phase 1.
- [ ] Unit: framework repair từ reason-string emit chỉ dẫn shorten/body cụ thể (không chỉ default).
- [ ] Manual: grade Task 2 → section có prose + collocations; reopen detail = cache; share hiện nếu cached.
- [ ] Task 1 rewrite smoke/unit không regress.
- [ ] Không partial collocation cache; không re-bill loop.

## Risks (tóm tắt)

| Risk | Mitigation |
|------|------------|
| Soften gate trước khi có data | Phase 1 bắt buộc; gate soften gen-mode only + data-driven |
| Nới collocation hard-gate → re-bill | **Cấm** trong plan |
| UI-only che 500 | Phase 3 thin polish only; fix chính ở generation |
| Extra repair + wall 90s | Chỉ sau prompt/repair mapper; giữ budget |
| Alignment #141 tăng length pressure | Fix bằng recenter prompt / fit-300, không rollback feature |

## Related / already shipped

- Issue #141 / PR #142 — Task 2 rewrite alignment with sentence corrections + logic chains (done).
- Issue #81 — rewrite reliability wall budget + failureCode (done).
- Issue #105 — `word_over_max` repair conflict (done; still verify Task 2 residual).

## Open Questions

None blocking plan — user chốt surface = full essay rewrite; places = results Task 2 lẻ + detail/history/share.

<!-- slug: task-2-full-essay-rewrite-reliability-parity-with-task-1 -->
