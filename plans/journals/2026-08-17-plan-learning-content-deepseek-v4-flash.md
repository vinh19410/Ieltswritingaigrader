---
title: Plan learning content DeepSeek V4 Flash
date: 2026-08-17
summary: "Hard-mode plan: isolate 3 learning surfaces to deepseek-v4-flash; issue #222"
---

# Plan learning content DeepSeek V4 Flash

## What happened

User asked `/ak:plan --github --advice` to switch writing guide, collocations, and sample essay generation to DeepSeek V4 Flash.

Scouted 3 services all read `OPENAI_MODEL` (prod luna). Grading shares that env — cannot flip globally. Official DeepSeek: JSON OK, thinking default on, `max_tokens`, text-only (no `image_url`). Prewarm 2026-08-16 503 on luna.

Kongming `--advice` failed 402. Red-team reviewers not spawned (same). Main agent locked host-aware adapter + all 3 surfaces on Flash.

## Decision

- `LEARNING_CONTENT_MODEL` default `deepseek-v4-flash`; optional dedicated url/key; no fallback model to `OPENAI_MODEL`
- Official host: thinking top-level disabled, flatten images, `max_tokens`
- Custom gateway: keep Task 1 `image_url`, dual token fields
- No cache version bump
- Helper is sole API-key gate (remove early OPENAI_API_KEY throw)

Plan: `plans/260817-2058-learning-content-deepseek-v4-flash/plan.md`
Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/222 (`ready to review`)

## Next steps

`/ak:plan validate` then `/ak:cook` that plan path. Set VPS `LEARNING_CONTENT_MODEL=gpt-5.6-luna` before deploy if smoke not done.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
