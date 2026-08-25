---
phase: 3
title: "Docs, env comments, operator smoke"
status: pending
priority: P2
effort: "1h"
dependencies: [1]
---

# Phase 3: Docs, env comments, operator smoke

## Overview

Revert lời WIP “grading/onboarding = Flash”. Ghi: grading = `OPENAI_*`; text rewrite + 3 learning surfaces = `LEARNING_CONTENT_*`; T1 visual rewrite = official OpenAI. Smoke chỉ trên **grade mới** (cache miss).

## Context Links

- Live architecture: `docs/system-architecture.md:322` (3 learning surfaces only — **không** có câu “grading / rewrite stay on OPENAI_MODEL”)
- WIP sai: `apps/api/.env.example:20-24`, `docs/deployment-guide.md:148-152`, `apps/api/src/ai-usage-log/model-pricing.ts:8-9`

## Requirements

- Functional: `.env.example` comment: `LEARNING_CONTENT_*` = guide / colloc / sample **+ text rewrite**. `OPENAI_MODEL` / `OPENAI_MODEL_TASK1` = grading + onboarding + extract. `OPENAI_VISION_BASE_URL` chỉ cho rewrite visual (và không claim extract đổi host trong PR này).
- Functional: Comment-out hoặc đừng để `LEARNING_CONTENT_BASE_URL=https://api.deepseek.com` kề `LEARNING_CONTENT_API_KEY=` rỗng — copy example không được boot-throw.
- Functional: `docs/deployment-guide.md` revert grading khỏi learning list. `docs/system-architecture.md:322` thêm 1–2 câu text-rewrite share learning runtime; T1 visual rewrite official OpenAI.
- Functional: `model-pricing.ts` comment: Flash = learning + text rewrite, **không** grading.
- Non-functional: Rollback = SET **cặp** `LEARNING_CONTENT_MODEL` + `LEARNING_CONTENT_BASE_URL` + key của host list được model đó. Chỉ flip model khi URL còn `api.deepseek.com` → luna 4xx trên cả 4 surface. Không unset model (unset = Flash).
- Non-functional: Smoke trên submission **mới**. Không reuse kết quả đã cache luna.

## Related Code Files

- Modify: `apps/api/.env.example`
- Modify: `docs/deployment-guide.md`
- Modify: `docs/system-architecture.md`
- Modify: `apps/api/src/ai-usage-log/model-pricing.ts` (comment only)
- Optional at ship: `docs/project-changelog.md`

## Implementation Steps

1. Viết lại comment `.env.example`. Official URL không kèm key rỗng làm default copy-paste.
2. Deployment guide smoke:
   - (0) `grep resolveLearningContentRuntime apps/api/src/grading/grading.service.ts` = 0 (fail-closed over-scope).
   - (a) `GET {LEARNING_CONTENT_BASE_URL}/v1/models` thấy Flash (không `/models` trần).
   - (b) **Grade mới** Task 2: usage `type=grading` = `OPENAI_MODEL` / luna.
   - (c) Rewrite của grade đó (cache miss): `type=grading_rewrite` = `deepseek-v4-flash`.
   - (d) Grade mới Task 1 published+hash: rewrite usage vision luna + `image_url`.
3. Architecture `:322`: bổ sung, không search-replace câu phantom.
4. Pricing comment khớp lock #4.
5. Rollback paragraph: pair model+url+key.

## Success Criteria

- [x] Không còn docs/env/pricing claim grading dùng Flash
- [x] `:322` mô tả text rewrite share `LEARNING_CONTENT_*`
- [x] Rollback cảnh báo pair host; unset = Flash
- [x] Smoke bắt grade mới + grep gate; không secret

## Risk Assessment

| Risk | Signal | Response |
|---|---|---|
| Operator đọc WIP docs flip grading | usage `grading` = Flash | Grep gate (0) + Phase 1 revert |
| Rollback chỉ SET model | 4xx trên `api.deepseek.com` | Runbook pair URL/key |
| Smoke trên submission cũ | log luna, tưởng ship fail | Bắt grade mới |

## Security Considerations

Không paste key, URI prod, hay essay vào issue/docs.
