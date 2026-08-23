---
title: Rewrite after grade DeepSeek plan
date: 2026-08-23
summary: "Plan POST /grading/:id/rewrite sang DeepSeek Flash; grading giữ OPENAI; red-team + issue #240"
---

# Rewrite after grade DeepSeek plan

## What happened

`/ak:plan --github --advice` cho rewrite sau chấm dùng DeepSeek. HEAD: rewrite + grading = `OPENAI_MODEL`. WIP 14 file đã kéo cả grading/onboarding sang Flash. Official Flash text-only.

Kongming MCP fail (`gpt-5.6-sol` 502). Counsel cùng model: hybrid GO, không ship WIP grading.

Red-team 3 lens: nhận file map, factory test, cache-miss-only, revert extract/inventory vision pin, rollback pair URL+model. Từ chối `REWRITE_*`, cache gate, harden helper, quota, `extra_body`.

Issue #240 `ready to review`.

## Decision

Text rewrite reuse `LEARNING_CONTENT_*`. T1 `verified_visual` = official OpenAI. Grading giữ `resolveModelForTask`. DeepSeek chỉ cache miss / grade mới.

## Next steps

`/ak:cook --advice plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md` — không `git add -A`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
