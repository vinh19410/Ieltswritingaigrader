## Plan ready to review

**Branch:** `develop`

**Plan:** [plans/260817-2058-learning-content-deepseek-v4-flash/plan.md](plans/260817-2058-learning-content-deepseek-v4-flash/plan.md)

**Brainstorm report:** None found

**Mode:** `/ak:plan --github --advice` (auto-detected **hard**). Kongming `--advice` failed 402 (Grok Build balance). Design lock by main agent from 2 researcher reports + scout.

## Summary

Switch **only** the three learning surfaces (writing guide, collocations, sample essay) to official model id `deepseek-v4-flash`. Grading / rewrite / onboarding / file-extract stay on `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`.

Isolation: `LEARNING_CONTENT_MODEL` (code default Flash) + optional `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY` falling back to `OPENAI_*`. Host-aware completion adapter: official `api.deepseek.com` gets thinking disabled, `max_tokens`, string-only messages; current custom gateway keeps Task 1 `image_url` and dual token fields. No cache version bump — existing luna caches serve until force/prewarm.

## Acceptance criteria

- 3 surfaces call `deepseek-v4-flash` when `LEARNING_CONTENT_MODEL` is unset or set to Flash
- Grading/rewrite/onboarding/extract still follow `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`
- Official DeepSeek host: no `image_url`, `max_tokens` set, thinking disabled
- Custom gateway: Task 1 still sends `image_url`; model still Flash
- Public GET does not regenerate a `current` luna cache
- Admin `?force=true` / prewarm miss uses the new model
- Collocation empty `content` retries once
- API typecheck + writing-questions tests green

## Open questions

- Does the current `OPENAI_BASE_URL` gateway list `deepseek-v4-flash`? Operator gate: `GET /v1/models` before prod.
- Task 1 sample essay on official DeepSeek is text-only (no chart pixels). In scope. Rollback: `LEARNING_CONTENT_MODEL=gpt-5.6-luna`.
- Hybrid (Task 1 essay stays on luna) is a scope cut — say so before cook if wanted.

## Deploy note

Code default is Flash. If VPS must stay on luna until smoke: set `LEARNING_CONTENT_MODEL=gpt-5.6-luna` **before** deploying the new image, then flip to Flash after `/v1/models` + one Task 1 / Task 2 generate smoke.

## Phases

1. Runtime helper + wire 3 services
2. Completion adapter + collocation empty retry
3. Docs, pricing, operator smoke

## Research

- [researcher-01](plans/260817-2058-learning-content-deepseek-v4-flash/reports/researcher-01-deepseek-v4-flash-api.md)
- [researcher-02](plans/260817-2058-learning-content-deepseek-v4-flash/reports/researcher-02-learning-content-model-routing.md)

Official docs: https://api-docs.deepseek.com/ · https://api-docs.deepseek.com/guides/json_mode · https://api-docs.deepseek.com/guides/thinking_mode · https://api-docs.deepseek.com/api/create-chat-completion
