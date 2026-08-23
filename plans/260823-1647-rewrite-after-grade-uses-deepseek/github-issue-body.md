**Branch:** `develop`

**Plan:** [plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md](plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md)

**Brainstorm report:** None found

## Summary

Sau khi chấm xong, `POST /grading/:submissionId/rewrite` (UI auto-fetch) dùng DeepSeek Flash cho **text rewrite**. Grading giữ `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`. Task 1 `verified_visual` giữ official OpenAI vision (Flash text-only).

Reuse `LEARNING_CONTENT_*`. Không thêm `REWRITE_*`. Working tree đang dirty over-scope (grading/onboarding → Flash) — cook revert theo file map trong plan.

## Acceptance criteria

- Fresh Task 2 / T1 unverifiable rewrite (cache miss) → `deepseek-v4-flash`
- Task 1 `verified_visual` → official OpenAI + `image_url`
- `GradingService` vẫn `resolveModelForTask`
- Onboarding / extract / inventory / watermark = HEAD
- Official DeepSeek: `max_tokens`, thinking disabled, dedicated key
- Cached rewrite đủ metadata vẫn HIT — DeepSeek chỉ miss/fresh
- Focused API rewrite/runtime tests + typecheck xanh

## Open questions

None.

## Rollback

SET cặp model + baseURL + key. Không unset `LEARNING_CONTENT_MODEL` (unset = Flash). Không chỉ flip model khi URL còn `api.deepseek.com`.
