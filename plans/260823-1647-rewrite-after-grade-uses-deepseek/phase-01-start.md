---
phase: 1
title: "Wire rewrite dual-runtime + revert over-scope"
status: pending
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Wire rewrite dual-runtime + revert over-scope

## Overview

Rewrite text đi learning runtime (DeepSeek Flash). Rewrite Task 1 có ảnh đi official OpenAI vision **chỉ trong rewrite service**. Revert WIP grading, onboarding, extract, inventory, watermark, controller.

## Context Links

- Plan: [plan.md](./plan.md) locks #1–#7 + WIP file map
- Scout: [reports/scout-rewrite-routing.md](./reports/scout-rewrite-routing.md)

## Requirements

- Functional: `GradingRewriteService` hai runtime. Text = `resolveLearningContentRuntime`. Visual = `resolveVisionRuntime`. Chọn theo `hasVisual` (`imageUrl`), không theo `task===task1`.
- Functional: Text = `buildLearningContentCompletionParams`. Visual = `json_object` + `max_completion_tokens` + `image_url`.
- Functional: `resolveVisionRuntime` — official `https://api.openai.com/v1`, không inherit `OPENAI_BASE_URL`. Model `OPENAI_MODEL_TASK1` \|\| `OPENAI_MODEL` \|\| luna.
- Functional: Revert HEAD: `grading.service.ts`, `onboarding.service.ts`, `file-extraction.service.ts`, `task1-visual-inventory.service.ts`, `remove-watermark-via-gpt-image-2.ts`, `writing-questions.controller.ts`.
- Non-functional: Official DeepSeek thiếu `LEARNING_CONTENT_API_KEY` → constructor throw (cùng helper learning). **Deploy pin key trước image** nếu VPS trỏ `api.deepseek.com`. Không lazy-init trong plan này.
- Non-functional: không bump framework version. Cache hit không đổi. DeepSeek chỉ trên miss.

## Architecture

```
UI results (cache miss / grade mới)
  → POST /grading/:submissionId/rewrite
  → resolveGradingRewriteSource
  → hasVisual?
       no  → learning client (Flash)
       yes → vision client (luna / TASK1) + image_url
  → persist (cache không đọc model)
```

`gradeEssay` không gọi rewrite.

## Related Code Files

- Modify: `apps/api/src/grading/grading-rewrite.service.ts`
- Modify: `apps/api/src/grading/grading-rewrite-generation.ts`
- Modify: `apps/api/src/grading/grading-openai-runtime.ts`
- Revert HEAD: `grading.service.ts`, `onboarding.service.ts`, `file-extraction.service.ts`, `task1-visual-inventory.service.ts`, `remove-watermark-via-gpt-image-2.ts`, `writing-questions.controller.ts`
- Reuse: `learning-content-openai-runtime.ts`, `learning-content-completion-params.ts`
- Do not modify: `grading.controller.ts`, `grading-rewrite-cache.ts`, `grading-rewrite-source.ts`, web

## Implementation Steps

1. Giữ `resolveVisionRuntime` + tests. Đừng regress `resolveModelForTask`.
2. Rewrite constructor: hai runtime, hai client.
3. Call site theo `imageUrl`.
4. Generation: visual raw OpenAI; text `buildLearningContentCompletionParams`.
5. `git checkout HEAD --` sáu file over-scope. Confirm `resolveModelForTask` ~HEAD `:100`.
6. Không đụng prompt / cache.

## Success Criteria

- [x] Text miss → learning model
- [x] Visual miss → vision + `image_url`
- [x] `grep resolveLearningContentRuntime` = 0 trên `grading.service.ts` và `onboarding/`
- [x] Extract / inventory / watermark lại `OPENAI_BASE_URL` như HEAD
- [x] Operator đã pin `LEARNING_CONTENT_API_KEY` nếu host official — ghi trong Phase 3 trước merge prod

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Cook commit grading→Flash | import learning trong `grading.service.ts` | Revert; lock #4 |
| Flatten URL + stamp `verified_visual` | Flash log + `verified_visual` không image | Visual phải vision client |
| Missing dedicated key + official URL | boot throw | Pin key trước image; env example không default official+empty |
| Extract vision pin lọt PR | OCR 401 official OpenAI | Revert extract/inventory/watermark |

## Security Considerations

Không gửi `OPENAI_API_KEY` sang official DeepSeek (helper hiện tại). Không harden trailing-dot trong PR này — cùng class learning đã ship. Không log apiKey.
