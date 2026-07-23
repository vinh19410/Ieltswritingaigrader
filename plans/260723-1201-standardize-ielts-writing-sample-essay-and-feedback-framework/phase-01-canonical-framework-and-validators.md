---
phase: 1
title: "Canonical framework and structural validators"
status: completed
priority: P1
effort: "5h"
dependencies: []
---

# Phase 1: Canonical framework and structural validators

## Overview

Tạo source of truth thuần TypeScript cho rule Task 1/2 và validator cấu trúc dùng chung. Không đưa semantic idea quality vào hard gate.

## Context Links

- [Research synthesis](./research/research-synthesis.md)
- [Predecessor plan](../260721-1936-grading-feedback-framework-task1-task2/plan.md)

## Requirements

- Functional: tách canonical **generation constraints** và **feedback coaching guidance**; Task 2 + Task 1 map/data/process; validate role/order, blank paragraph, word count, reported count, sentence count; tạo sample-specific semantic source hash.
- Functional: Task 2 exactly 4 roles, 250–300 words, intro 2 sentences, body1/body2 5–7 sentences; Task 1 exactly 4 roles, ≥150 words, overall 2 sentences, no conclusion.
- Non-functional: pure helpers, không Nest dependency, không package mới; semantic rules chỉ xuất hiện dưới dạng prompt/eval expectations.

## Architecture

- `ielts-writing-framework.ts`: constants/types/builders; map/process route bằng normalized type, còn data chart dùng một instruction yêu cầu model tự phân loại single/multi-year từ question/visual. `task1Mode` chỉ tồn tại trong eval gold metadata, không giả lập runtime contract.
- `ielts-writing-structure-validator.ts`: normalized paragraph text, whitespace word count, tested English sentence segmentation, structured issue codes.
- `validated-writing-generation.ts`: request-wide 2-attempt budget, provider `maxRetries: 0`, repair chỉ khi validator fail; nhận injected model-call seam để production và eval dùng cùng orchestration; expose provider-start state để quota/telemetry phân biệt pre-provider và paid-attempt failure.
- Validator nhận task + role/content array + optional reported count; không phụ thuộc OpenAI response shape cụ thể.
- `sample-source-identity.ts`: hash task, normalized type, prompt và canonical visual identity; không dùng title/source URL/generic updatedAt.
- Prompt builders serialize question/essay như untrusted tagged data; rubric/output rules chỉ ở system instruction. Multimodal source chỉ nhận bounded HTTPS URL/content theo allowlist/configured policy.

## Related Code Files

- Create: `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts`
- Create: `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts`
- Create: `apps/api/src/ielts-writing-framework/ielts-writing-framework.test.ts`
- Create: `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.test.ts`
- Create: `apps/api/src/ielts-writing-framework/validated-writing-generation.ts`
- Create: `apps/api/src/ielts-writing-framework/validated-writing-generation.test.ts`
- Create: `apps/api/src/ielts-writing-framework/sample-source-identity.ts`
- Create: `apps/api/src/ielts-writing-framework/sample-source-identity.test.ts`
- Create: `apps/api/src/ielts-writing-framework/multimodal-source-policy.ts`
- Create: `apps/api/src/ielts-writing-framework/multimodal-source-policy.test.ts`

## Implementation Steps

1. Encode Task 2 paragraph/idea rules and Task 1 map/data/process rules as composable blocks; explicitly separate generation rules from coaching guidance used after official scoring.
2. Define stable issue codes: role mismatch, empty paragraph, word under/over, reported count mismatch, intro/overall/body sentence count.
3. Implement whitespace word counting consistent with existing rewrite prompt wording; implement sentence counter with fixtures for `e.g.`, decimals, initials, quotes, CRLF and repeated blank lines.
4. Implement bounded validated-generation orchestration with attempt kind (`initial`/`repair`), provider-request budget, provider-start signal and injected model call; persistence conflict is outside this helper and cannot reset budget.
5. Add semantic sample source hash and multimodal source policy: HTTPS only, bounded URL/prompt length, content-type/size checks when bytes are fetched, configurable trusted-host policy without private/link-local redirects.
6. Add prompt trust-boundary helpers/delimiters and adversarial instruction-injection fixtures; delimiters are defense-in-depth, while live eval owns the mandatory injection verdict.
7. Test Task 1/Task 2 branch isolation and ensure canonical rule text is shared rather than copied between callers.
8. Document semantic boundary: two distinct ideas, causal bridges and direct example relevance are eval-only; exact framework compliance is coaching/generation, not a direct band deduction.

## Success Criteria

- [x] Pure helpers compile without Nest/OpenAI/Mongo imports.
- [x] Structural validator returns deterministic issue codes for every numeric rule.
- [x] Sentence/word fixtures cover punctuation edge cases and normalization.
- [x] Task 1 mode blocks include required vocabulary/examples without leaking numeric guidance into map/process blocks.
- [x] Data-chart guidance does not claim deterministic single/multi-year classification in code; eval gold owns that expectation.
- [x] Validated-generation helper never exceeds two provider requests and never retries provider errors.
- [x] Sample source hash ignores title/source URL/timestamps but changes for task/type/prompt/visual identity.
- [x] Multimodal policy rejects non-HTTPS, disallowed/private redirect targets, oversized URLs/prompts and invalid content metadata.
- [x] Prompt assembly keeps untrusted data separated; live eval later proves injection success and system-canary leakage are zero.
- [x] `pnpm --filter @writebuddy/api test -- ielts-writing` passes, or narrow equivalent supported by current runner.

## Risk Assessment

Sentence segmentation can reject valid prose. Mitigate with explicit tested convention, conservative abbreviation list, and one repair retry rather than silently accepting invalid structure. Do not claim sentence count proves idea quality.
