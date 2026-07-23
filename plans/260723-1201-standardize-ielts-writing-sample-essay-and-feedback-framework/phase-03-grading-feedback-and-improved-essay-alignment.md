---
phase: 3
title: "Grading feedback and improved essay alignment"
status: completed
priority: P1
effort: "6h"
dependencies: [1]
---

# Phase 3: Grading feedback and improved essay alignment

## Overview

Dùng canonical framework để grading feedback chẩn đoán đúng logic gap và fresh improved essay tuân cấu trúc Task 1/2. Giữ schema và cached historical rewrites.

## Requirements

- Feedback coaching: chỉ rõ idea thiếu explanation/effect, causal bridge bị nhảy, example không chứng minh claim, hoặc hai ideas trùng; trích exact essay evidence và đưa concrete fix. Không dùng exact paragraph/sentence count để tự động hạ official band.
- Rewrite Task 2: 250–300 từ, intro 2 câu, body 5–7 câu; giữ stance/main arguments; tối đa một hypothetical illustration khi bài gốc thiếu; không bịa data/statistics.
- Rewrite Task 1: ≥150 từ, intro/overall/body1/body2, overall 2 câu, no conclusion; standard question loads published visual via `questionId` and preserves all source data; custom/missing-visual cases preserve facts present in essay/question text and are internally marked source-completeness unverifiable.
- Target: judge delta +0.5 đến +1.0 overall khi baseline <8.5, cap 9; baseline ≥8.5 không regress. Thiếu baseline thì natural/clear/deep. Không thêm targetBand request/profile coupling.
- Security/observability: essay/question/visual là untrusted data; log và await từng paid initial/repair attempt cho rewrite nhưng không log raw essay/model output. Quota chỉ refund nếu failure xảy ra trước provider request đầu tiên.

## Architecture

- Prompt builders import canonical rule blocks; existing issue #54 anchors become compatibility tests, không duplicate constants.
- `parseGeneratedRewriteResponse` chạy structural validator cho fresh JSON và đối chiếu reported word count với rendered paragraphs.
- `GradingRewriteService` dùng shared validated-generation seam, request-wide provider budget 2 và process-local single-flight theo `userId + submissionId`; persistence conflict chỉ reread/validate winner, không recurse vào generation. Standard Task 1 load published question/source identity và gửi visual multimodally. Cached valid legacy/current rewrite path không bị invalidated/rejudged.

## Related Code Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading.service.spec.ts`
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading-generated-rewrite-response.ts`
- Modify: `apps/api/src/grading/grading-generated-rewrite-response.test.ts`
- Modify: `apps/api/src/grading/grading-rewrite.service.ts`
- Modify: `apps/api/src/grading/grading-rewrite.service.test.ts`
- Modify: `apps/api/src/ai-usage-log/ai-usage-log.types.ts`
- Modify: `apps/api/src/ai-usage-log/ai-usage-log.service.ts`
- Modify: `apps/api/src/grading/grading.controller.ts`
- Modify: `apps/api/src/grading/grading.controller.test.ts`
- Read/verify: `apps/api/src/writing-questions/writing-questions.service.ts`
- Modify: `apps/api/src/grading/grading.module.ts`

## Implementation Steps

1. Replace local Task 1/Task 2 prose with shared builders; retain official descriptors/JSON contract and explicitly state framework layout is coaching guidance after descriptor-based scoring.
2. Expand feedback instructions for six gap types: unsupported claim, missing causal bridge, irrelevant example, missing effect, topic/support contradiction, duplicate ideas; require exact quote + explanation + concrete rewrite.
3. Add full Task 1 sample-style rules to rewrite prompt; tighten Task 2 word/sentence/idea rules while preserving one-example carve-out.
4. Serialize question/essay as tagged untrusted input. For standard Task 1, resolve published question by `questionId`, validate source identity/visual policy and send the visual multimodally; for custom/missing visual, set internal source-completeness `unverifiable`. Validate fresh rewrite roles/counts/word count; expose compact issue text to one repair call. Global added-example cardinality = max 1 per essay.
5. Add process-local single-flight and refactor persistence conflict handling: reread stored winner and validate cache metadata; never reset provider budget or regenerate recursively. Document that cross-process duplicates remain possible by accepted scope.
6. Log and await paid rewrite attempts (`initial`/`repair`) with model, tokens, latency, framework version, validation outcome and source-completeness; redact essay/output/provider bodies.
7. Track whether provider work started. Controller refunds quota only for pre-provider failures; paid validation/repair failures consume the reservation.
8. Keep existing cache fast path unchanged; validation applies only to newly generated/repair responses.
9. Add negative leakage, prompt-injection, alternative-valid-layout band-neutrality, no-generic-advice, visual source preservation, custom-source limitation, global-example-cardinality, retry budget, single-flight, quota-refund boundary and conflict-winner tests.

## Success Criteria

- [x] Prompt tests prove canonical rules are injected into correct task/type branches only.
- [x] Fresh invalid rewrite cannot persist; repaired valid rewrite persists once.
- [x] Cached historical rewrite is returned without new model call or framework-version invalidation.
- [x] Persistence conflict cannot cause a second generation cycle; request provider count never exceeds 2.
- [x] Concurrent same-process rewrite misses coalesce; cross-process duplicate risk remains documented because distributed locking is explicitly out of scope.
- [x] Official band scoring remains descriptor-driven for alternative valid paragraph layouts; framework gaps appear as coaching, not automatic penalties.
- [x] Rewrite usage ledger awaits all paid attempts without raw learner/model content; quota is refunded only when no provider request started.
- [x] Standard Task 1 rewrite receives the published visual and preserves source facts; custom/missing-visual output is not falsely certified as source-complete.
- [x] Feedback requires evidence-backed gap diagnosis; semantic correctness delegated to Phase 4 judge.
- [x] `pnpm --filter @writebuddy/api test -- grading` and full API tests pass.

## Risk Assessment

Longer prompts may affect cost/band calibration. Centralize wording, measure token/band regression, and reject keyword-only semantic gates. Repair retry doubles cost only on structurally invalid generations.
