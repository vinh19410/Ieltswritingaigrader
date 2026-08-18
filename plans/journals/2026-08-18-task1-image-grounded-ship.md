# 2026-08-18 — Task 1 image-grounded learning (issue #228)

Shipped to `develop` as workspace **v0.0.49**.

## What shipped
One vision inventory (luna / `OPENAI_MODEL_TASK1` + dataUrl) persisted on `writing_questions`. Three Flash surfaces consume inventory text. Official DeepSeek remains text-only.

## Decisions
- Stamp gate is the invalidation. Public GET must not `$unset` G/C/E.
- Same-bytes new URL updates persisted `imageUrl` without a second vision call.
- #227 `not_vietnamese` stays; inventory labels must be quoted in hints.

## Residual
Live smoke of map `6a156b2648e1713b2ca370c6` + 1 chart + 1 process after deploy. Unit tests cannot prove luna does not invent warehouse.

## Validation
API typecheck green. 196 focused tests green (inventory, guide, colloc, essay, prewarm, hash, admin).
