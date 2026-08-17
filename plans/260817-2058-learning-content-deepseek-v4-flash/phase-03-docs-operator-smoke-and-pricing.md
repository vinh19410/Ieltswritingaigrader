---
phase: 3
title: "Docs, pricing, operator smoke"
status: pending
priority: P2
effort: "2h"
dependencies: [1, 2]
---

# Phase 3: Docs, pricing, operator smoke

## Overview

Ghi env isolation + operator smoke trước prod. Thêm giá Flash vào usage cost. Không chạy prewarm fleet trong PR.

## Context Links

- `apps/api/.env.example` (phase 1 đã thêm env)
- `docs/deployment-guide.md:101-129` — example VPS env thiếu `OPENAI_MODEL` / learning env
- `docs/system-architecture.md:318` — `OPENAI_MODEL_TASK1` grading-only
- `apps/api/src/ai-usage-log/model-pricing.ts` — unknown model → cost 0
- Official pricing (2026-08-16): Flash off-peak miss $0.22 in / $0.66 out; peak $0.44 / $1.32. Peak UTC 01–04 và 06–10.
- Compose `env_file: .env` — thêm var không cần đổi compose. Ops: `/opt/writebuddy/.env`

## Requirements

- Functional: `MODEL_PRICING['deepseek-v4-flash']` dùng **off-peak miss** rates ($0.22 / $0.66) + comment peak/cache. `computeCost` không còn 0 cho Flash. Không model peak-hour table v1.
- Functional: docs nói rõ 3 surface ≠ grading model. Rollback 1 dòng env.
- Functional: operator checklist: list models → smoke 1 Task 2 guide + 1 Task 1 sample (có ảnh) + 1 collocation. Fail → không set prod / rollback.
- Non-functional: không prewarm `--apply` trong plan này. Không bump version.

## Architecture

Docs-only + pricing map. Runtime đã xong phase 1–2.

Smoke (operator, không commit secret):

```text
# 0) Before new image: pin LEARNING_CONTENT_MODEL=gpt-5.6-luna on VPS if /v1/models not confirmed
# 1) Confirm model id on the chosen base URL (Authorization: Bearer <learning-or-openai key>; path /v1/models)
GET {LEARNING_CONTENT_BASE_URL|OPENAI_BASE_URL}/v1/models
# expect data[].id includes deepseek-v4-flash

# 2) Prefer admin UI sequential G→C→E (already auth). Raw POST needs Clerk admin Bearer.
#    Each generate-* handler is throttled 2/60s — do Task 2 then wait if retrying.
#    Dev DB, one published Task 2
POST /admin/questions/:id/generate-writing-guide?force=true
POST /admin/questions/:id/generate-collocations?force=true
POST /admin/questions/:id/generate-sample-essay?force=true

# 3) One published Task 1 with image — same 3 POSTs (wait if 429)

# 4) Confirm ai_usage_log.model == deepseek-v4-flash AND completion text non-empty
# 5) Confirm grading still logs OPENAI_MODEL / OPENAI_MODEL_TASK1
# 6) After smoke: set LEARNING_CONTENT_MODEL=deepseek-v4-flash (or unset only if you accept code default Flash)
```

Off-peak prewarm nếu operator muốn đồng bộ cache (UTC ngoài 01–04 và 06–10). Không bắt buộc để ship.

## Related Code Files

- Modify: `apps/api/src/ai-usage-log/model-pricing.ts`
- Modify: `apps/api/src/ai-usage-log/model-pricing.test.ts` nếu có; không thì thêm case Flash ≠ 0
- Modify: `docs/deployment-guide.md` — example env + 1 subsection "Learning content model"
- Modify: `docs/system-architecture.md` — 1 đoạn cạnh `OPENAI_MODEL_TASK1`: 3 learning surface dùng `LEARNING_CONTENT_MODEL`
- Modify: `docs/docker-hub-vps-deploy-runbook.md` runtime key list nếu file list `OPENAI_API_KEY` only
- Modify: `README.md` chỉ nếu đoạn prewarm/admin còn nói "OpenAI" như model duy nhất — 1 câu Flash
- Do not: `GUIDE_SCHEMA_VERSION`, framework version, public contracts

## Implementation Steps

1. Pricing row + test `computeCost('deepseek-v4-flash', 1_000_000, 1_000_000) === 0.22+0.66`.
2. `deployment-guide.md`: thêm 3 env vào example; subsection smoke (auth + `/v1/models` + throttle) + rollback **set** `LEARNING_CONTENT_MODEL=gpt-5.6-luna` (cấm “unset”). Ghi cache persist Flash là one-way trừ force lại.
3. `system-architecture.md`: learning ≠ grading. Cache không invalidate khi đổi model.
4. Runbook: 1 dòng env mới nếu có bảng secret/runtime.
5. README: chỉ khi câu hiện tại nói 3 surface dùng `OPENAI_MODEL`.
6. Không chạy live generate trong PR. Checklist là docs.

## Success Criteria

- [x] Admin usage tính $ Flash ≠ 0
- [x] Deploy docs list `LEARNING_CONTENT_MODEL` + optional url/key
- [x] Architecture docs: grading vẫn `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`
- [x] Operator smoke steps copy-paste được, không chứa secret
- [x] Typecheck + pricing test xanh

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Peak rate underestimate | Cost dashboard thấp giờ VN chiều | Comment trong `model-pricing.ts`. Không làm peak table v1. |
| Operator quên set VPS env | Prod vẫn luna sau deploy (code default Flash **nếu unset**) | Code default Flash. Nếu VPS **không** set var → 3 surface nhảy Flash ngay. **Ghi rõ:** deploy image mới + unset = cắt luna. Muốn giữ luna đến smoke xong: set `LEARNING_CONTENT_MODEL=gpt-5.6-luna` **trước** deploy, rồi đổi Flash sau smoke. |
| Docs stale | Người sau flip `OPENAI_MODEL` | Câu cấm flip trong cả 2 docs. |

**Load-bearing deploy order:** set `LEARNING_CONTENT_MODEL=gpt-5.6-luna` trên VPS trước khi ship nếu chưa confirm `/v1/models`. Sau smoke, đổi Flash. Default code Flash cho local/dev không set env.

## Security Considerations

Smoke docs không paste key. `/v1/models` dùng cùng secret runtime — không commit output. Không publish raw usage logs lên issue GitHub.
