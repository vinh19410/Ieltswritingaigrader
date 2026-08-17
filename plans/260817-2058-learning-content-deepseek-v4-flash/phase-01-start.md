---
phase: 1
title: "Runtime helper + wire 3 services"
status: pending
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Runtime helper + wire 3 services

## Overview

Tách model/key/url của 3 surface học khỏi `OPENAI_MODEL`. Một helper, 3 constructor. Chưa đổi shape `chat.completions.create` — phase 2 làm adapter.

## Context Links

- [plan.md](./plan.md) locked decisions 1–2, 5, 7–8
- `apps/api/src/grading/grading-openai-runtime.ts` — precedent env isolate (`OPENAI_MODEL_TASK1`)
- `apps/api/src/writing-questions/writing-guide.service.ts:78-84`
- `apps/api/src/writing-questions/collocation.service.ts:57-63`
- `apps/api/src/writing-questions/sample-essay-framework.service.ts:53-59`

## Requirements

- Functional: 3 service resolve model từ `LEARNING_CONTENT_MODEL` (trim, default `deepseek-v4-flash`). Key/url: `LEARNING_CONTENT_*` nếu set, else `OPENAI_*`. Helper là **cổng key duy nhất** — xóa `if (!OPENAI_API_KEY) throw` hiện tại ở 3 constructor (`writing-guide.service.ts:78-81`, `collocation.service.ts:58-60`, `sample-essay-framework.service.ts:54`). Dedicated `LEARNING_CONTENT_API_KEY` phải boot được khi `OPENAI_API_KEY` trống.
- Functional: Sample essay vẫn `createGradingOpenAiClient({ apiKey, baseURL })` với creds đã resolve. Guide/colloc giữ `new OpenAI({ apiKey, baseURL })`.
- Non-functional: không đọc `OPENAI_MODEL` ở 3 service. Không fallback model về `OPENAI_MODEL`.
- Non-functional: unit test helper (mirror `grading-openai-runtime.test.ts`).

## Architecture

```
ConfigService
  → resolveLearningContentRuntime(config)
      model   = trim(LEARNING_CONTENT_MODEL) || 'deepseek-v4-flash'
      apiKey  = trim(LEARNING_CONTENT_API_KEY) || OPENAI_API_KEY
      baseURL = trim(LEARNING_CONTENT_BASE_URL) || OPENAI_BASE_URL
  → service stores `this.runtime = { model, apiKey, baseURL }`
  → this.model = runtime.model
  → client from runtime.apiKey / runtime.baseURL
```

Public GET / admin POST / prewarm không đổi. Chúng gọi service method; model nằm constructor.

Không bump version cache. Cache luna `current` vẫn hit.

## Related Code Files

- Create: `apps/api/src/writing-questions/learning-content-openai-runtime.ts`
- Create: `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts`
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts` — constructor + comment luna
- Modify: `apps/api/src/writing-questions/collocation.service.ts` — constructor + comment
- Modify: `apps/api/src/writing-questions/sample-essay-framework.service.ts` — constructor
- Modify: `apps/api/src/writing-questions/sample-essay-framework.service.test.ts:148` — stub `LEARNING_CONTENT_MODEL` thay `OPENAI_MODEL`
- Modify: `apps/api/.env.example` — 3 dòng env + comment "không đổi OPENAI_MODEL"
- Do not: `grading-openai-runtime.ts`, grading/rewrite/extract/onboarding, version constants, prewarm/admin controllers

## Implementation Steps

1. Tạo helper + const `LEARNING_CONTENT_DEFAULT_MODEL = 'deepseek-v4-flash'`. `config.get(key)` **không** dùng Nest default arg (empty string phải trim → default). Throw nếu apiKey trống sau fallback — message: `LEARNING_CONTENT_API_KEY or OPENAI_API_KEY is required`.
2. Export type reader tối thiểu (`get<T>(key): T | undefined`) để test không cần Nest. Return `{ model, apiKey, baseURL }`.
3. Wire 3 constructor: gọi helper **trước** khi new OpenAI; gán `this.runtime`; xóa early `OPENAI_API_KEY` throw. Xóa comment luna — thay "learning-content runtime; token budget in phase 2 adapter".
4. Sửa sample-essay test stub key. Guide/colloc tests dùng generic `get` — không gãy; optional thêm assert sau phase 2.
5. `.env.example`:

```
# Learning surfaces (guide / collocations / sample essay). Not grading.
LEARNING_CONTENT_MODEL=deepseek-v4-flash
# LEARNING_CONTENT_BASE_URL=
# LEARNING_CONTENT_API_KEY=
```

6. Test helper:
   - unset → model `deepseek-v4-flash`
   - set `LEARNING_CONTENT_MODEL= gpt-5.6-luna ` → trim → `gpt-5.6-luna`
   - empty/whitespace model → default Flash
   - key/url fallback OPENAI_*
   - dedicated key/url win
   - missing both keys → throw
   - `LEARNING_CONTENT_API_KEY` set + `OPENAI_API_KEY` unset → boot OK

## Success Criteria

- [ ] `this.model` 3 service không đọc `OPENAI_MODEL`
- [ ] Default Flash khi env unset
- [ ] Rollback env `LEARNING_CONTENT_MODEL=gpt-5.6-luna` không cần code
- [ ] `learning-content-openai-runtime.test.ts` xanh
- [ ] sample-essay-framework.service.test.ts vẫn xanh sau đổi stub key
- [ ] `pnpm --filter @writebuddy/api test -- writing-questions/learning-content-openai-runtime` + 3 service test files

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Gateway không list Flash | `/v1/models` miss id; 503 "no channel" giống luna | Phase 3 smoke. Rollback env luna. Optional set `LEARNING_CONTENT_BASE_URL=https://api.deepseek.com` + key riêng. |
| Quên 1 service | Guide/colloc/essay lệch model | Grep `OPENAI_MODEL` trong `writing-questions/*.service.ts` = 0 hits (trừ comment lịch sử nếu còn). |
| Test stub miss | sample-essay test vẫn pass vì không assert model | Phase 2 assert `request.model`. |

## Security Considerations

Không log apiKey. Env mới không commit. Optional dedicated key cho phép tách billing DeepSeek khỏi gateway grading — không bắt buộc v1.
