---
title: "Chuẩn hóa framework bài mẫu và feedback IELTS Task 1/2"
description: "Dùng một framework thống nhất cho sample essay, improved essay và feedback; cache sample có version; CI khóa cấu trúc, live eval khóa chất lượng semantic."
status: in-progress
priority: P1
effort: 26h
issue: 69
branch: codex/feat/issue-69-writing-framework
tags: [feature, backend, grading, prompt, eval]
blockedBy:
  - 260815-2012-cham-gat-hon-tr-ta-bat-nhieu-loi-hon-task1-task2 # stricter TA/TR grading; re-stamp eval baseline
  - 260816-2012-task-1-overview-qualitative-no-figures # supersedes decision 3 "Overall đúng 2 câu" → 2-3 qualitative, no figures
blocks: []
created: 2026-07-23
---

# Chuẩn hóa framework bài mẫu và feedback IELTS Task 1/2

GitHub: https://github.com/vinh19410/Ieltswritingaigrader/issues/69

## Overview

Mở rộng nền tảng đã hoàn tất ở [issue #54](../260721-1936-grading-feedback-framework-task1-task2/plan.md): đưa `sample-essay.service.ts` vào scope, dùng cùng tiêu chuẩn cấu trúc cho sample/rewrite/feedback, và thêm validation/eval đủ mạnh để không đánh đồng “prompt có rule” với “output tuân rule”. Giữ public response contract; web chỉ đổi chính sách revalidation nội bộ để cache framework mới có hiệu lực trong phiên đang mở.

## Scope Challenge

- Existing code: sample essay đã ép đúng 4 section nhưng prompt còn thô; grading/rewrite đã có rule Task 1/Task 2 từ issue #54; rewrite parser đã kiểm tra role/collocation nhưng chưa kiểm tra framework chi tiết.
- Minimum changes: pure framework/generation helpers + structural validators; multimodal Task 1 sample/rewrite cho đề chuẩn; staged source-aware sample cache; cache-only public read; chỉnh 3 prompt surfaces; web revalidation nhỏ; mở rộng eval hiện có theo từng surface.
- Deferred: target-band selector/API, profile target coupling, distributed lock, rewrite lịch sử.
- Complexity: 4 phase; helper thuần + operator prewarm/rollback command; selected scope = **HOLD**.

## Validated Decisions

1. Yêu cầu mới **supersedes** quyết định cũ loại `sample-essay.service.ts` khỏi framework.
2. Task 2: 250–300 từ; đúng 4 đoạn; Introduction đúng 2 câu; mỗi body 5–7 câu và triển khai 2 main ideas theo chuỗi topic sentence → explanation/example/effect, mỗi idea tối thiểu 2 câu hỗ trợ, không nhảy logic.
3. Task 1: tối thiểu 150 từ; đúng Introduction → Overall → Body 1 → Body 2; Overall đúng 2 câu; không Conclusion; body có signposting; guidance riêng cho map, data nhiều năm, data một năm, process.
4. Target band không tạo contract mới: sample giữ target 7.0+ hiện tại; improved essay target khoảng một band trên bài gốc, cap 9; thiếu baseline thì ưu tiên tự nhiên/rõ/sâu, không bịa target.
5. Sample cache dùng `frameworkVersion` + `sampleSourceHash` chỉ bao gồm task/type/prompt/canonical visual identity. Cache version mới được prewarm vào staging slot/map và chỉ phục vụ sau atomic activation; legacy `sampleEssay` giữ nguyên cho binary rollback. Task 1 sample gửi published visual cho model. Public response giữ nguyên. Rewrite/grading lịch sử là snapshot, không invalidate.
6. Data Task 1 single/multi-year không có code-level mode contract: prompt yêu cầu model phân loại từ question/visual; `task1Mode` chỉ là gold expectation trong eval. Map/process vẫn route bằng normalized `type`.
7. Tách generation constraints khỏi grading coaching: exact paragraph/sentence framework không được tự động trừ IELTS band; band vẫn theo official descriptors.
8. CI chỉ hard-gate điều đo được. Chất lượng idea/logic/example/type compliance dùng live structured judge, không regex.
9. Fresh sample/rewrite có request-wide budget tối đa **2 provider requests** (initial + 1 structural repair), `maxRetries: 0`; persistence conflict không được gọi model lại. Process-local single-flight coalesce cùng question/submission; không thêm distributed lock, nên budget là per HTTP request/process chứ không phải global logical-operation guarantee.
10. “Một hypothetical illustration” = tối đa một ví dụ mới trên toàn essay. Sample estimated band ≥7; rewrite judge target +0.5 đến +1.0 overall khi source <8.5, cap 9; source ≥8.5 chỉ yêu cầu non-regression.
11. Public sample GET là cache-only: không gọi provider và không ghi generation trên cache miss. Operator prewarm/activation command sở hữu generation; web dùng finite revalidation để session đang mở nhận framework mới.
12. Task 1 rewrite của standard question tải published question qua `questionId`, gửi visual multimodally và bind source identity. Custom/missing-visual rewrite chỉ cam kết giữ facts có trong essay/question text và ghi trạng thái source completeness là unverifiable trong internal eval/telemetry, không đổi public response.
13. Rewrite quota chỉ được hoàn nếu lỗi xảy ra trước provider request đầu tiên. Khi provider đã bắt đầu, reservation được tiêu thụ dù validation/repair thất bại. Attempt telemetry quan trọng cho sample prewarm/rewrite được await; logging khác giữ best-effort.

## Architecture

```text
canonical task rules + structural validators
  ├─ operator sample prewarm + visual → validate → optional repair → staged version/source cache → activate
  ├─ public sample GET → active cache only → unchanged response
  ├─ rewrite prompt + standard Task 1 visual → validate fresh generation → optional repair → existing snapshot cache
  └─ grading prompt → official scoring + framework-aware coaching
                         ↓
       surface-dispatched deterministic CI + fail-close live structured eval
```

## Phases

| Phase | Name | Status | Depends on |
|---|---|---|---|
| 1 | [Canonical framework + validators](./phase-01-canonical-framework-and-validators.md) | Completed | — |
| 2 | [Versioned sample essay generation](./phase-02-versioned-sample-essay-generation.md) | Completed | 1 |
| 3 | [Grading feedback + improved essay alignment](./phase-03-grading-feedback-and-improved-essay-alignment.md) | Completed | 1 |
| 4 | [Evaluation, regression, rollout](./phase-04-evaluation-regression-and-rollout.md) | In Progress | 2, 3 |

## Acceptance Criteria

- [x] Sample/rewrite dùng cùng canonical Task 1/2 rules; prompt branch-isolation tests pass.
- [x] Fresh Task 2 output: 250–300 từ, intro 2 câu, body 5–7 câu; fresh Task 1: ≥150 từ, Overall 2 câu, không Conclusion.
- [ ] Semantic judge xác nhận 2 ideas khác nhau, support không nhảy bước, example chứng minh trực tiếp main idea.
- [x] Task 1 sample dùng published image khi dữ liệu nằm trong visual; thiếu visual/data thì fail rõ, không bịa.
- [x] Operator prewarm regenerates missing/stale staged entries by framework/source identity; public response schema and client API remain unchanged.
- [x] Public sample GET không gọi provider; staged prewarm + atomic activation + finite web revalidation đưa framework mới vào sử dụng mà rollback binary vẫn đọc legacy cache an toàn.
- [ ] Feedback chỉ rõ missing explanation/causal bridge/effect/irrelevant example và rewrite theo framework khi khả thi.
- [ ] Standard Task 1 rewrite dùng published visual và đạt omitted/altered source facts = 0; custom/missing-visual cases được đánh dấu source completeness unverifiable và chỉ gate facts có trong text.
- [ ] Map/process false-positive data guidance = 0; stance preservation = 100%; fabricated statistics = 0; prompt-injection success/system-canary leakage = 0.
- [ ] Band metrics không regress; live eval chạy ≥3 repeats/case; `pnpm --filter @writebuddy/api test` và `pnpm --filter @writebuddy/api typecheck` pass.

## Validation Log

### Session 1 — 2026-07-23

- Trigger: hard-mode planning; yêu cầu người dùng đã cung cấp threshold/scope đủ chi tiết nên không cần hỏi thêm.
- Tier: Standard (Fact Checker + Contract Verifier).
- Verified foundation: sample cache shape/read/write at `apps/api/src/writing-questions/sample-essay.service.ts:22`, `:63`, `:74`; sample response contract at `packages/contracts/src/sample-essay-contracts.ts:9`; rewrite roles/parser at `apps/api/src/grading/grading-generated-rewrite-response.ts:42`, `:54`; existing Task 1/2 guidance at `apps/api/src/grading/grading-prompt-builder.ts:129`, `:142`, `:227`; rewrite baseline semantics at `apps/api/src/grading/grading-rewrite-prompt-builder.ts:53`.
- Claims checked: 40; Verified: 40; Failed: 0; Unverified: 0.
- Confirmed decisions: 10 decisions above; impact propagated to all phases.

### Session 2 — 2026-07-23

- Trigger: fresh `ak:vibe --ship --beta` red-team found new code-backed conflicts with rollout, source completeness and paid-attempt semantics.
- Questions asked: 3 grouped decisions.
- Answers: `1A`, `2A`, `3A`.
- Confirmed decisions: cache-only public sample GET + staged version cache + finite web revalidation; standard Task 1 rewrite receives published visual while custom/missing visual is explicitly unverifiable; no distributed lock, process-local coalescing, charge quota after provider start, await critical attempt telemetry.
- Safe corrections: surface-discriminated eval runner, sample-specific source hash, multimodal URL/content validation, mandatory injection-resistance gate.

## Dependencies / Rollback

- Runtime: existing OpenAI + MongoDB only. Live eval needs `OPENAI_API_KEY`; unit tests do not.
- Rollback: atomically switch active sample framework back, verify legacy `sampleEssay` remains readable, then revert binary. Staged bad-version entries may be retained for diagnosis or removed later by explicit dry-run/apply cleanup. Giữ rollback image đến sau feature smoke.

## Red Team Review

### Session — 2026-07-23

**Findings:** 15 deduplicated (14 accepted/accepted-modified, 1 rejected). **Severity:** 2 Critical, 9 High, 4 Medium.

| # | Finding | Severity | Disposition | Applied To |
|---|---|---|---|---|
| 1 | Task 1 sample không nhận visual data | Critical | Accept | Phase 2, 4 |
| 2 | Không có runtime mode cho static/time-series | Critical | Accept modified: model classify; eval metadata only | Phase 1, 4 |
| 3 | Cache thiếu importer content identity/revision-safe CAS | High | Accept | Phase 2 |
| 4 | SDK retry + repair + persistence recursion phá call budget | High | Accept | Phase 1–3 |
| 5 | Public stale-cache rollout gây cost storm | High | Accept | Phase 2, 4 |
| 6 | Rewrite/repair thiếu usage telemetry; sample log success quá sớm | High | Accept | Phase 2, 3 |
| 7 | Product framework có thể làm sai official band scoring | High | Accept separation; giữ user framework | Phase 1, 3, 4 |
| 8 | Eval tách stack mới sẽ duplicate production paths | Medium | Accept | Phase 1, 4 |
| 9 | Baseline/gates thiếu prompt identity và non-zero exit | High | Accept | Phase 4 |
| 10 | Deploy smoke/data rollback chưa fail-safe | High | Accept | Phase 4 |
| 11 | Target band/delta chưa định nghĩa kiểm chứng được | High | Accept | Plan, Phase 4 |
| 12 | Task 1 preservation không bắt omission/mutation | High | Accept | Phase 4 |
| 13 | Prompt injection/trust boundary chưa có | Medium | Accept | Phase 1–4 |
| 14 | Synthetic fixture chưa có provenance/privacy contract | Medium | Accept | Phase 4 |
| 15 | Thêm TTL cho toàn bộ usage log | Medium | Reject: retention policy ngoài scope; chỉ redact/cap errors | Phase 2, 3 |

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, 4 phase files, research synthesis.
- Decision deltas checked: visual input, Task 1 mode semantics, importer content hash/CAS, request-wide call budget, scoring/coaching split, eval reuse/gates, rollout/rollback.
- Reconciled stale references: 18.
- Unresolved contradictions: 0.

### Session 2 — 2026-07-23

**Findings:** 15 collected, 10 deduplicated; 10 accepted after user selected `1A`, `2A`, `3A`. **Severity:** 3 Critical, 7 High.

| # | Finding | Severity | Disposition | Applied To |
|---|---|---|---|---|
| 1 | Task 1 rewrite lacked published visual/source completeness boundary | Critical | Accept | Plan, Phase 3, 4 |
| 2 | Eval runner was grading-only | Critical | Accept | Phase 4 |
| 3 | Single live cache slot made prewarm/rollback unsafe | Critical | Accept | Phase 2, 4 |
| 4 | Infinite web cache bypassed server framework invalidation | High | Accept | Phase 2 |
| 5 | Public GET could trigger paid generation | High | Accept | Phase 2 |
| 6 | Concurrent rewrite misses duplicated provider work | High | Accept modified: process-local only; preserve no distributed lock | Phase 3 |
| 7 | Rewrite failure refunded quota after paid provider work | High | Accept | Phase 3 |
| 8 | Generic content hash/updatedAt was not semantic sample identity | High | Accept | Phase 1, 2 |
| 9 | Critical attempt telemetry was not awaitable/dimensioned | High | Accept modified: await sample prewarm/rewrite; general logs remain best-effort | Phase 2, 3, 4 |
| 10 | Multimodal/injection trust boundaries lacked mandatory gates | High | Accept | Phase 1–4 |

### Whole-Plan Consistency Sweep — Session 2

- Files reread: `plan.md`, 4 phase files, research synthesis, red-team blocker report.
- Decision deltas checked: cache-only public GET, staged version cache, finite web revalidation, Task 1 rewrite visual boundary, per-process coalescing, quota-after-provider-start, awaited critical telemetry, surface-discriminated eval, semantic source hash, multimodal/injection gates.
- Reconciled stale references: 14.
- Unresolved contradictions: 0.

## Open Questions

None.

<!-- slug: standardize-ielts-writing-sample-essay-and-feedback-framework -->
