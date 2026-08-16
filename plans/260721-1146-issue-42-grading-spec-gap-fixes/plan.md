---
title: "Issue 42 grading spec gap fixes"
description: "Lấp gap grading vs IDP band-spec: word-count warning, strengthsSummary 5-7, Full Test weighting (T1+2×T2)/3, Task 2 result/consequence prompt."
status: pending
priority: P1
effort: "1d"
tags: [grading, contracts, ielts, issue-42]
created: 2026-07-21
source_issue: "https://github.com/vinh19410/Ieltswritingaigrader/issues/42"
branch: "feat/issue-42-grading-spec-gap-fixes"
ship_mode: beta
route: feature
---

# Issue 42 — IELTS Grading Spec ↔ Grader Gap Fixes

> **Stale-status check (2026-08-15):** gaps G1/G2/G4 show signs of already
> being implemented in code. Verify each gap against current `apps/api` before
> cooking; mark resolved gaps stale instead of re-implementing. Recorded by the
> stricter TR/TA grading plan (`260815-2012-...`, issue #197) during its
> cross-plan sweep.

## Overview

Grader hiện ~80% khớp spec. Plan này lấp 4 gap đã chốt trong issue #42:

| Gap | Deliverable |
|-----|-------------|
| **G1** | Word-count warning (code, deterministic) |
| **G2** | `strengthsSummary` 5–7 câu coaching |
| **G3** | Full Test overall = round0.5((T1 + 2×T2) / 3) |
| **G4** | Prompt Task 2: cause→effect→result/consequence depth |

**Không đụng** band descriptors / calibration đã tune.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Contract optional `wordCountWarning` + `strengthsSummary` (BC với record cũ) | P1 |
| 2 | Service inject `wordCount` + `wordCountWarning` sau AI validate | P1 |
| 3 | Prompt yêu cầu `strengthsSummary` + G4 guidance Task 2 | P1 |
| 4 | Sửa Full Test weighting UI | P1 |
| 5 | UI banner warning + block strengths summary + i18n EN/VI | P1 |
| 6 | TDD unit tests + typecheck/check pass | P1 |

## Locked decisions (từ issue + plan)

1. **G1 code, không LLM** — thresholds: T1 min 150 / over >220; T2 min 250 / over >340.
2. **`wordCountWarning` shape:** `{ status: 'under' \| 'over', min, count, messageVi }` — omit khi trong khoảng an toàn. `min` = ngưỡng tối thiểu chính thức; với `over`, `min` vẫn là min task (150/250) để FE biết yêu cầu bài; count = word count thực.
3. **`strengthsSummary`:** `z.array(z.string().min(1)).min(5).max(7).optional()` — optional BC; prompt bắt buộc khi chấm mới.
4. **G4:** chỉ tăng cường prompt, **không** thêm sub-criterion key mới.
5. **i18n:** FE dùng keys EN/VI từ `status`/`count`/`min`; `messageVi` là fallback/API-side.
6. **Service inject `wordCount`** deterministic (hiện chỉ lưu essay, không luôn gắn response).

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [TDD pure word-count helper](./phase-01-start.md) | Pending | — |
| 2 | [Contracts](./phase-02-contracts-and-word-count-warning.md) | Pending | 1 |
| 3 | [Service inject warning + wordCount](./phase-03-service-inject-warning-and-wordcount.md) | Pending | 2 |
| 4 | [Prompt strengthsSummary + G4](./phase-04-prompt-strengthssummary-and-g4.md) | Pending | 2 |
| 5 | [Full Test weighting fix](./phase-05-full-test-weighting-fix.md) | Pending | — |
| 6 | [UI banners + i18n](./phase-06-ui-banners-and-i18n.md) | Pending | 2, 5 |

Phases 4 và 5 có thể song song sau phase 2. Phase 6 sau contracts (types) + weighting.

## Architecture (data flow)

```text
essay.content
  → count words (service)
  → buildWordCountWarning(task, count)
  → OpenAI grade (prompt includes strengthsSummary + G4 for T2)
  → Zod validate AI fields
  → merge { wordCount, wordCountWarning?, strengthsSummary? }
  → FE: OverallBand banner + strengths block; Full Test summary uses weighted avg
```

## Touchpoints

- `packages/contracts/src/grading-contracts.ts`
- `packages/contracts/test/` (hoặc test cạnh contracts)
- `apps/api/src/grading/word-count-warning.ts` (new pure helper)
- `apps/api/src/grading/grading.service.ts`
- `apps/api/src/grading/grading.service.spec.ts`
- `apps/api/src/grading/grading-prompt-builder.ts`
- `apps/web/src/app/components/full-test-results.tsx`
- `apps/web/src/app/components/grading-results-score-sections.tsx` / `GradingResults.tsx`
- `apps/web/src/i18n/locales/{en,vi}/common.json` (hoặc submission.json)
- `apps/web/src/app/app-flow-store.ts` (nếu type GradingResult local)

## Scope OUT

- Không đổi descriptors/calibration/eval thresholds
- Không accounts / essay history
- Không crawler / publish
- Không đổi overall band formula của single essay (chỉ Full Test aggregate)

## Success Criteria

- [ ] T1 count&lt;150 / T2 count&lt;250 → `status: under` + UI banner
- [ ] T1 count&gt;220 / T2 count&gt;340 → `status: over` + UI banner
- [ ] In-range → no `wordCountWarning`
- [ ] New grades prompt for `strengthsSummary` 5–7; schema accepts optional for old records
- [ ] Full Test overall = `roundToNearestHalf((t1 + 2*t2) / 3)`
- [ ] `pnpm typecheck` + focused unit tests pass; no descriptor/calibration changes

## Risks

| Risk | Mitigation |
|------|------------|
| AI omit/wrong-length strengthsSummary → grading fail | optional schema + prompt self-check; if fail rate spikes, soften to strip-invalid later |
| G3 changes displayed score | intentional official IELTS weight; update any snapshot tests |
| Token/latency increase G2 | accept; no schema bloat beyond one string array |
| messageVi vs i18n drift | FE prefer i18n keys; messageVi secondary |

## Open questions (resolved in plan)

- G4 sub-criterion? → **No**, prompt only.
- EN message? → **Yes** via FE i18n; API keeps `messageVi`.

## Validation Log

### Verification Results
- Claims checked: 12
- Verified: 11 | Failed: 0 | Unverified: 1
- Tier: Full
- Key evidence:
  - `full-test-results.tsx:64` average uses `(t1+t2)/2` — G3 needed
  - `grading.service.ts:47` wordCount computed; not returned on result object — G1 inject needed
  - `grading-contracts.ts:138-154` no wordCountWarning/strengthsSummary yet
  - `app-flow-store.ts:9` `GradingResult = Omit<GradingResponse,"essay">` auto-picks new fields
  - `grading-prompt-builder.ts:225-308` JSON template lacks strengthsSummary
- Unverified: live OpenAI token delta for G2 (accept risk)

### Decisions (from issue #42 — no re-interview)
1. G1 code thresholds T1 150/220, T2 250/340 — confirmed
2. G2 array 5–7 optional schema — confirmed
3. G3 weighted formula — confirmed
4. G4 prompt-only — confirmed
5. i18n EN/VI on FE + messageVi API — confirmed

## Red Team Review

| ID | Severity | Finding | Disposition |
|----|----------|---------|-------------|
| RT1 | High | AI returns strengthsSummary length ∉ [5,7] → entire grade fails | **Accept** — strip invalid array before Zod in service |
| RT2 | Medium | `over` warning needs max for i18n; issue only has min | **Accept** — add optional `max` to warning object for over; keep min always |
| RT3 | Medium | selective `grading_results` insert omits new fields | **Accept** — persist wordCount, warning, strengthsSummary when present |
| RT4 | Low | Shared submission path must surface new fields | **Reject** — uses gradingResponseSchema / GradingResponse passthrough (`shared-submission-contracts.ts`) |
| RT5 | Low | Prompt token growth | **Reject** — accepted product trade-off in issue |

### Applied plan deltas
- Phase 2: wordCountWarning includes optional `max` (required when status=over via service; schema optional number)
- Phase 3: strip invalid strengthsSummary before safeParse; persist new fields
- Phase 6: FE i18n uses status + count + min + max

### Whole-Plan Consistency Sweep
- No contradictions remain between plan.md and phases after RT1–RT3.
- thresholds, optional strengthsSummary, weighted formula consistent across files.

## Validation gates

- [x] `ak plan validate` format OK
- [x] Validation log + red-team applied
- [x] Whole-plan consistency sweep clean

<!-- slug: issue-42-grading-spec-gap-fixes -->
