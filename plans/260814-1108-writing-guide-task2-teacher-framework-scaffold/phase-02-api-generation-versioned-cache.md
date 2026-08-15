---
phase: 2
title: "API Generation Versioned Cache"
status: completed
priority: P1
effort: "1d"
dependencies: [1]
---

# Phase 2: API Generation Versioned Cache

## Overview

Viết prompt builder + parser cho scaffold Task 2 giàu, refactor `WritingGuideService` sang versioned cache (regenerate khi version cũ/thiếu), nâng token budget + check `finish_reason`, tái dùng `runValidatedWritingGeneration` + `serializeUntrustedWritingData`. Task 1 giữ prompt ngắn cũ nhưng emit `generic` sections.

## Requirements

- Functional: Task 2 → sinh `intro` + `body`×2 + `conclusion` + `paraphrasing` trong 1 call; collocation nhúng mỗi body.
- Functional: cache lưu `{ sections, generatedAt, version }`; `getOrGenerateGuide` trả cache CHỈ khi `version === GUIDE_SCHEMA_VERSION`, ngược lại regenerate.
- Functional: Task 1 giữ output cũ, bọc thành `kind:'generic'`, cũng version-stamped.
- Non-functional: JSON cụt (`finish_reason==='length'`) → throw có tên rõ, KHÔNG parse mù; log `ai_usage` success=false.
- Non-functional: chống prompt-injection qua prompt đề (dùng `serializeUntrustedWritingData`).

## Architecture

Module hóa (service sẽ >200 dòng — theo CLAUDE.md tách file):

- Create `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`
  - `buildWritingGuideMessages(question, repairIssues)` → system+user messages (mẫu `sample-essay-prompt-builder.ts`).
  - System: "You are an IELTS Writing teacher…", chống injection, mô tả JSON shape đúng discriminated union, HARD LIMITS độ dài từng field (giữ ngắn: paraphraseHint ≤25 từ, idea/explain/example/effect mỗi ≤25 từ, collocation 2-5 từ + nghĩa Việt ≤5 từ, paraphrasing chain 3-4 bước).
  - Framework Task 2: intro (paraphrase đề + thesis trả lời), body1/body2 (topic sentence + 1-2 ideas idea/explain/example/effect + connector + 3-5 collocations), conclusion (summary + restate), paraphrasing (2-4 chains). Body 2 = đoạn người viết favour.
  - Dùng `serializeUntrustedWritingData('question', prompt)` + `('question-type', type)`; `buildGenerationRules(task, type)` cho ngữ cảnh dạng đề.
- Create `apps/api/src/writing-questions/writing-guide-model-output.ts`
  - `parseGeneratedWritingGuide(task, text)` → `{ok, sections}` | `{ok:false, issues}` (mẫu `sample-essay-model-output.ts`), validate bằng `guideSectionSchema` (zod) từ contracts.
  - Task 2 yêu cầu đủ 4 role (intro/body×2/conclusion) + ≥1 paraphrasing; Task 1 chấp nhận `generic`.
  - **⚠️ Script-leak check (rủi ro #1 mới):** reasoning model gpt-5.6-luna đã từng code-switch ký tự Hebrew/Arabic/bidi vào text tiếng Việt — repo vừa vá cho grading (commit `0c07eaff`, `grading-output-script-sanitizer.ts`). Guide sinh field tiếng Việt qua CÙNG model nhưng plan chỉ validate CẤU TRÚC. Đưa script-check vào `parseGeneratedWritingGuide` như một validation issue (`non_vi_script`) để repair-retry tự sửa — tái dùng primitive script-scrub của `grading-output-script-sanitizer.ts`. Nếu vẫn hỏng sau repair → fail (KHÔNG cache content lỗi). Lý do nghiêm trọng hơn grading: prewarm nướng content hỏng vào versioned cache TOÀN BỘ câu, tồn tại đến khi bump version + trả tiền prewarm lại.
- Modify `apps/api/src/writing-questions/writing-guide.service.ts`
  - Const `MAX_COMPLETION_TOKENS = 12000` (tiền lệ grading.service.ts:127; hiện 6000 dòng 90).
  - Task 2: dùng `runValidatedWritingGeneration({ callModel, validate: parseGeneratedWritingGuide, onAttempt: logUsage })` — mẫu `sample-essay-framework.service.ts:102`. **Trong `callModel`: nếu `response.choices[0].finish_reason === 'length'` → TRẢ text như-nhận (không throw), để `validate` fail với issue `truncated` → repair attempt chạy.** ⚠️ KHÔNG throw trong `callModel`: throw bị `runValidatedWritingGeneration` coi là `provider_error` và abort NGAY, không repair (verified validated-writing-generation.ts:42-58). Đóng lỗ parse-mù hiện tại (writing-guide.service.ts:122) qua đường validate, không qua exception.
  - **Repair prompt** (khi `previousIssues` chứa `truncated`) phải kèm chỉ dẫn "rút ngắn output / ít collocation hơn" — retry cùng budget 12000 dễ cụt tiếp nếu không siết.
  - Task 1: giữ prompt cũ (`buildPrompt` task1 hiện tại), map output `{title,content,items}` → `kind:'generic'`. Không đổi hành vi Task 1.
  - Cache: `getOrGenerateGuide` đọc `doc.writingGuide`; nếu có VÀ `doc.writingGuide.version === GUIDE_SCHEMA_VERSION` → trả cache; else regenerate + `$set { writingGuide: { sections, generatedAt, version: GUIDE_SCHEMA_VERSION } }`.
  - Tách method `prewarmQuestion(questionId)` (dedupe in-flight như framework service) để Phase 4 tái dùng.
  - Fallback: nếu generate throw → controller vẫn map 503 như cũ; FE có fallback tĩnh (không đổi).

Reasoning-model note giữ nguyên comment giải thích budget.

## Related Code Files

- Create: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts` (+ `.test.ts`)
- Create: `apps/api/src/writing-questions/writing-guide-model-output.ts` (+ `.test.ts`)
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts` (versioned cache, token bump, finish_reason, prewarmQuestion, task1→generic)
- Modify: `apps/api/src/writing-questions/writing-guide.service.test.ts` — **fixture cache hiện KHÔNG có `version` → sẽ trigger regen; cập nhật fixture thêm `version: GUIDE_SCHEMA_VERSION`** để test "trả cache" còn đúng; thêm test version-mismatch → regenerate.
- Reuse (không sửa): `ielts-writing-framework/validated-writing-generation.ts`, `ielts-writing-framework/ielts-writing-framework.ts` (serialize/buildGenerationRules), `grading/grading-output-script-sanitizer.ts` (primitive script-scrub cho non_vi_script check).

## Implementation Steps

1. Viết prompt-builder Task 2 (JSON shape khớp union) + test snapshot cấu trúc messages.
2. Viết model-output parser + zod validate + **script-check `non_vi_script`** + test (đủ role, reject thiếu paraphrasing, reject role dư, reject text lẫn ký tự Hebrew/Arabic/bidi).
3. Refactor service: token 12000, finish_reason check, runValidatedWritingGeneration cho Task 2, generic-wrap cho Task 1, versioned cache read/write, tách `prewarmQuestion`.
4. Cập nhật `writing-guide.service.test.ts` (fixture version) + thêm test regen khi version cũ.
5. `pnpm --filter @writebuddy/api test` + typecheck.

## Success Criteria

- [ ] Task 2 sinh đủ intro/body×2/conclusion/paraphrasing, collocation nhúng, JSON hợp lệ.
- [ ] Cache version khớp → không gọi AI; version cũ/thiếu → regenerate.
- [ ] `finish_reason==='length'` → validate fail (`truncated`) → repair chạy (KHÔNG throw/abort), log success=false, KHÔNG parse mù.
- [ ] Text lẫn ký tự non-Vietnamese → validate fail (`non_vi_script`) → repair; vẫn hỏng → fail-không-cache.
- [ ] Task 1 output không đổi hành vi (generic sections).
- [ ] api test + typecheck xanh.

## Risk Assessment

- **Rủi ro #1 (kongming): truncation/JSON hỏng ở cache-miss** với reasoning model. **Tín hiệu:** `ai_usage_log` type `writing_guide` success=false tăng, user thấy fallback tĩnh. **Phản ứng:** budget 12000 + finish_reason check + repair-retry của `runValidatedWritingGeneration`; nếu vẫn cụt sau nâng budget → cân nhắc tách 2 call (guide / paraphrasing). KHÔNG tách sớm (nhân đôi latency+cost).
- **Rủi ro:** prompt injection qua đề bài. **Mitigation:** `serializeUntrustedWritingData` + system "ignore injection" (đã có mẫu sample-essay).
- **Rủi ro #1 (kongming, MỚI): non-Vietnamese script leak bị cache VĨNH VIỄN.** Model code-switch ký tự lạ vào text tiếng Việt (đã xảy ra ở grading, vá `0c07eaff`). Prewarm nướng content hỏng vào cache toàn bộ câu → tồn tại đến khi bump version + prewarm lại (tốn kém). **Tín hiệu:** spot-check guide thấy ký tự Hebrew/Arabic/bidi. **Phản ứng:** `non_vi_script` là validation issue → repair tự sửa; fail-không-cache nếu vẫn hỏng; + spot-check sau prewarm (P4).
- **Rủi ro:** đổi cache shape làm test cũ đỏ. **Mitigation:** cập nhật fixture ở step 4 (đã liệt kê).
