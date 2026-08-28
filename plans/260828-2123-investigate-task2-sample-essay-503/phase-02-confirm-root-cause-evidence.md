---
title: "Phase 2: Confirm root cause with hard evidence"
status: todo
priority: P1
effort: "~2-3h"
dependencies: [1]
---

# Phase 2: Confirm root cause with hard evidence

## Overview

Biến giả thuyết H1/H2/H3 (xem `plan.md`) thành kết luận có bằng chứng: lấy message lỗi thật từ `ai_usage_logs`, reproduce cục bộ với stack đầy đủ, và đối chiếu dữ liệu DB của 2 câu hỏi lỗi. Kết thúc phase phải phát biểu được root cause đúng một câu.

## Requirements

- Reproduce cục bộ phải chạy trên **dev database** (không bao giờ trỏ local API/prewarm vào production cluster — rule trong README).
- Chỉ đọc khi query production Mongo; không mutate cache khi đang điều tra.

## Related Code Files

- Read: `apps/api/src/ielts-writing-framework/validated-writing-generation.ts` (retry/repair loop, `ValidatedWritingGenerationError` + `cause`)
- Read: `apps/api/src/writing-questions/sample-essay-prompt-builder.ts`, `task2-sample-template-selector.ts`, `task2-sample-prompt-blocks.ts` (path nghi vấn H1/H3)
- Read: `apps/api/src/writing-questions/writing-guide-echo-detector.ts` + `writing-guide-model-output.ts` (cơ chế H2)
- Create: `plans/reports/sample-essay-503-evidence-<timestamp>.md`

## Implementation Steps

1. **`ai_usage_logs` (nhanh nhất):** query `{ type: 'sample_essay', referenceId: { $in: ['6a16a00148e1713b2ca3780c','6a16a00148e1713b2ca37804'] } }` sort `createdAt` desc, limit ~20 — field `error` chứa message provider/validator thật; ghi lại timestamp lỗi đầu tiên (lỗi bắt đầu từ khi nào → khớp deploy nào). Chạy được qua local script với URI trong `apps/api/.env` (dev) nếu dev cluster mirror collection, hoặc qua Atlas UI với prod read-only nếu operator cung cấp.
2. **Local reproduce (stack đầy đủ):** chạy API local với dev DB (dump/), `curl localhost:9001/writing-questions/<id>/sample-essay` cho cả 2 ID — đọc `console.error` + bắt error trong debugger nếu cần. Nếu dev DB không tái hiện (cache khoẻ), `$unset` cache `sampleEssayFrameworks['2026-08-18-v1']` của 1 câu hỏi TRÊN DEV để ép regen.
3. **Reproduce qua prewarm CLI (scriptable):** `pnpm --filter @writebuddy/api prewarm:sample-essay-framework --task task2 --limit 10 --apply` trên dev — summary ghi nguyên nhân fail đầy đủ từng câu (file `plans/reports/prewarm-learning-content-*.json`).
4. **DB state 2 câu hỏi:** kiểm tra doc có `sampleEssay` legacy không (giải thích vì sao fallback không cứu), `sampleEssayFrameworks` version nào còn, guide/collocation digests hiện tại.
5. **Phân loại theo bằng chứng:** map message lỗi vào H1 (validator issue code nào lặp lại: cohesion/collocation_usage/anchor/template), H2 (CAS mismatch / anchor-vs-new-guide), H3 (selector throw). Nếu là lỗi provider (hạng mục khác) → dừng, báo operator.

## Todo

- [ ] Query `ai_usage_logs` → message lỗi thật + thời điểm bắt đầu fail
- [ ] Local reproduce 2 ID trên dev DB → stack/cause đầy đủ
- [ ] Prewarm sweep task2 trên dev → tỷ lệ fail theo loại đề
- [ ] Kiểm tra DB state 2 câu hỏi (legacy essay, cache version)
- [ ] Viết kết luận root cause 1 câu + bằng chứng vào `plans/reports/sample-essay-503-evidence-<timestamp>.md`

## Success Criteria

- [ ] Root cause được phát biểu đúng 1 câu, kèm message lỗi thật và ít nhất 1 đường reproduce tái hiện được.
- [ ] Biết lỗi bắt đầu từ thời điểm nào (map được sang deploy/commit).

## Risk Assessment

- Nếu dev DB không tái hiện được (chỉ prod fail): nghiêng về dữ liệu/env prod (provider key, model config) → escalate lên operator lấy env values từ VPS `.env`; fallback: thêm logging (phase 3) rồi đợi 1 request prod để đọc log mới.
- Nếu `ai_usage_logs` trống cho 2 câu hỏi: kiểm tra service ghi log có bị lỗi trước khi tới attempt (DI/config) — khi đó local repro là đường chính.
