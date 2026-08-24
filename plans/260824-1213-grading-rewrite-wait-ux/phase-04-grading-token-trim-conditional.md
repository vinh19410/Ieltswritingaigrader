---
title: "Phase 4: Grading token trim (conditional)"
phase: 4
status: todo
priority: P2
effort: "0.25-0.5 ngày (điều kiện)"
dependencies: [5]
---

# Phase 4: Grading token trim (conditional)

## Overview

Thời gian LLM trả lời gần như tuyến tính theo output tokens. Grading hiện đặt `max_completion_tokens: 12000`. Sau khi Phase 5 có số đo, nếu completion tokens thực tế median > 6k → trim JSON schema / prompt output để cắt trực tiếp 20-40% thời gian grading. Phase này **có điều kiện**: chỉ chạy nếu telemetry chứng minh cần.

## Requirements

- Ngưỡng kích hoạt: median `completion_tokens` từ Phase 5 > 6000 trong ≥7 ngày quan sát
- Nếu chạy: giảm verbosity của các trường không critical (rút gọn description dài, giới hạn số examples mỗi error category)
- Không cắt trường bắt buộc theo schema `GradingResponse` (bands, taskResponse, etc.)
- Không đổi shape response contract cho client
- Đo lường trước/sau: median tokens + p50 latency

## Architecture

- Prompt: sửa `buildGradingPrompt()` để yêu cầu output ngắn gọn (max N examples per error, description ≤ M words)
- Schema JSON: giữ nguyên field required; thêm hướng dẫn "keep description under 40 words per criterion" trong system prompt
- Không đổi `max_completion_tokens` (chỉ là trần, không phải target)

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Reference: `apps/api/src/grading/grading.service.ts` (nơi gọi prompt)
- Reference: `packages/contracts/src/grading-contracts.ts` (schema — không đổi)

## Implementation Steps

1. Đợi Phase 5 báo cáo median `completion_tokens` sau 7 ngày quan sát
2. **Gate**: nếu median ≤ 6000 → đóng phase này (không cần trim, skip). Nếu > 6000 → tiếp tục.
3. Đọc prompt builder hiện tại, xác định các trường verbose (thường: description criteria, examples list)
4. Thêm constraint text vào system prompt: "Keep each criterion description under 40 words. Provide max 3 examples per error category."
5. Chạy A/B mini trên 20 essay đại diện: đo tokens + latency + subjective quality của feedback (nhìn mắt)
6. Nếu quality không giảm rõ, ship. Nếu giảm rõ, nới constraint (60 words / 4 examples) và test lại

## Success Criteria

- [ ] Gate: median completion_tokens sau trim < median trước ≥25%
- [ ] Grading p50 latency giảm ≥15% so với baseline Phase 5
- [ ] Không hồi quy chất lượng feedback (human review 20 sample)
- [ ] Không hồi quy validation error rate (log `validationOutcome`)

## Risk Assessment

- **Rủi ro**: LLM cắt bớt content quan trọng khi bị ép ngắn → chất lượng feedback giảm. **Mitigate**: A/B human review 20 sample trước khi ship rộng.
- **Rủi ro**: LLM ignore length constraint → không giảm token. **Mitigate**: đo trước ship, nếu không hiệu quả → không ship, tìm cách khác (đổi model, structured output).
- **Assumption có thể vỡ**: median tokens > 6k. Nếu Phase 5 báo dưới ngưỡng, đóng phase này không tốn công.
- **Signal replan**: nếu Phase 5 báo grading p90 > 45s ổn định → chuyển sang xem xét streaming (thay vì trim).

<!-- Updated: Validation Session 1 - skip this vibe; no 7-day median tokens yet -->

Vibe #242 không implement phase này.
