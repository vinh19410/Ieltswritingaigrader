---
title: Wrap iPad writing-guide labels plan
date: 2026-08-16
summary: "FAST plan: container-query wrap for narrow guide pane; issue 207 ready to review"
---

# Wrap iPad writing-guide labels plan

## What happened
User asked iPad writing-guide text to wrap; desktop stay as-is. Screenshot = submit 3-col, left pane clips `LabeledHint` after today's 3-col ship.

Cause: `flex` + `w-32 shrink-0`, no `min-w-0`; group `overflow-hidden`. Pane 22% on Mini/Air/Pro 11 ≈ 225–263px.

## Decision
HOLD SCOPE. FAST. Kongming GO approach B: `@container/guide` full-pane, row at `@min-[272px]/guide`. Not viewport `xl`. Not always-stack.

Plan: `plans/260816-1957-wrap-ipad-writing-guide-labels/`
Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/207 (`ready to review`)

## Next steps
`/ak:cook` both phases one PR, forward `--advice`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
