---
title: "Journal: kế hoạch chuẩn hóa framework IELTS Writing"
date: 2026-07-23
type: technical-journal
status: completed
issue: 69
sourcePlan: ../260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework/plan.md
---

# Journal: kế hoạch chuẩn hóa framework IELTS Writing

## Context

Yêu cầu: lập kế hoạch chuẩn hóa cùng framework cho sample essay, improved essay và feedback IELTS Task 1/2. Kế thừa issue #54 đã `completed`; quyết định cũ loại sample essay khỏi scope được thay thế. Scope kế hoạch mới: **HOLD**. GitHub issue: #69.

## What happened

- Hoàn thiện plan 4 phase: canonical rules/validator, sample generation, grading/rewrite alignment, eval/rollout.
- Chốt acceptance criteria, dependency, risk, red-team reconciliation và rollback.
- Chỉ lập kế hoạch; không sửa source, test, contract, database hay runtime.

## Decisions

- Task 1 sample dùng multimodal visual khi dữ liệu nằm trong ảnh; thiếu visual thì fail rõ, không bịa.
- Sample cache hit chỉ khi `frameworkVersion` và importer `contentHash` cùng khớp; public response giữ nguyên.
- Tách official descriptor scoring khỏi framework coaching/generation; exact layout không tự động làm giảm band.
- Mỗi fresh sample/rewrite tối đa 2 provider requests: initial + 1 structural repair; provider `maxRetries: 0`.
- Tái dùng grading-eval stack hiện có; deterministic CI gate phần đo được, semantic structured judge fail-close phần logic/chất lượng.
- Rollout theo prewarm → activate → canary/smoke. Rollback binary và unset cache theo bad `frameworkVersion` bằng dry-run/apply command.

## Impact

Plan tạo ranh giới implementation rõ cho sample, rewrite, feedback, cache, cost control và quality gate; không đổi UI/public contract trong scope. Lịch sử rewrite giữ snapshot, không invalidate.

## Next

Thực thi issue #69 theo thứ tự phase sau khi plan được review/approve; chạy unit/typecheck, live eval ≥3 repeats/case và deploy smoke trước rollout. Unresolved questions: None.
