---
title: Official ship v0.0.58 — Task 1 comment grounding + Task 2 sample-essay 503 fix
date: 2026-08-29
---

# Official ship v0.0.58 — Task 1 comment grounding + Task 2 sample-essay 503 fix

## What shipped

Official promote of the develop window since v0.0.56 to `main`:

- **Task 1 body-paragraph comment data grounding** (issue #251 / PR #253, beta-released as v0.0.57): `paragraphFeedbackGuidance` Task 1 branch now requires body1/body2 comments to name an actual figure the paragraph reports, flags missing data on figure-bearing chart/graph/table visuals, ~60-word comment cap, map/process carve-out, qualitative overview both ways, never-invent-numbers across the entry.
- **Task 2 sample-essay 503 fix + observability** (issue #252 / PR #254): generation-mode Task 2 word ceiling 340 (coaching keeps 300), validation issues serialize measured deviation (`word_over_max(342 vs <=340)`), repair instruction quotes the measured overshoot, controller logs the full `error.cause` chain via `logSurfaceFailure`; failure-mode runbook in `docs/deployment-guide.md`.
- Planning docs for both efforts (`plans/260828-2123-*`) plus beta-ship journal, changelog v0.0.58 entry, roadmap/codebase-summary refresh.

## Why

- User feedback "Body paragraph thiếu số liệu" showed Task 1 per-paragraph comments were generic — the prompt had no data-anchoring requirement.
- All Task 2 sample-essay questions 503'd on production first access (issue #252); root cause was systematic word-ceiling overshoot exhausting the 2-attempt budget, hidden by a one-line error log.

## Decisions & lessons

- **Local `develop` was stale at official-ship time**: origin/develop already carried PR #253 + #254 (6 commits). The ship flow must merge `origin/develop` (not just `origin/main`) before reading the diff — the "docs-only" pre-flight diff became a code ship after syncing.
- Version accounting: beta ship #253 consumed v0.0.57; #254 landed without a bump, so the official promote took 0.0.57 → 0.0.58 to keep the production release distinct from the beta release.
- The 340 generation-mode ceiling is deliberately separate from the 300 coaching cap — mid-size models routinely land 330-385 on a "250-300" instruction, and one repair trims only ~30-50 words, so a tight ceiling converts an overshoot into a guaranteed 503.
- Subagent delegation (tester/code-reviewer/journal-writer/docs-manager) was unavailable in this session (model provider unconfigured); tests and the two-pass review ran inline instead. Tests: 1513/1513 (api 1131 fresh incl. 7 new, web 254, contracts 128), `pnpm test:ci` 8/8 green. Review: 0 critical (repair regex matches digits only; cause-chain log capped at 5).

## Trail

Issues #252 (closes on promote PR), #255 (plan-review tracker for #251's plan docs, closes on promote PR); #251 already closed by PR #253. Plans: `plans/260828-2123-investigate-task2-sample-essay-503/`, `plans/260828-2123-task1-body-comment-data-grounding/`. Beta journal: `plans/journals/2026-08-28-task-1-body-paragraph-comment-data-grounding-shipped-to-beta.md`.
