---
title: Task 1 body-paragraph comment data grounding shipped to beta
date: 2026-08-28
---

# Task 1 body-paragraph comment data grounding shipped to beta

## What shipped

Task 1 grading per-paragraph comments (body1/body2) now must anchor to actual figures the essay paragraph reports; figure-free chart/graph/table body paragraphs get an explicit missing-data flag. 60-word comment cap, map/process carve-out, qualitative-overview doctrine (both directions), never-invent-numbers across the whole paragraphFeedback entry.

## Why

User feedback 'Body paragraph thiếu số liệu' from /submit/6a156b2648e1713b2ca370db showed comments were generic — the comment bullet in paragraphFeedbackGuidance had no data-anchoring requirement.

## Decisions & lessons

- Rule lives in the PF guidance block, not TASK_1_FEEDBACK_GUIDANCE — avoids two copies drifting.
- Figure grounding is essay-side ('the paragraph reports') because the grading model never sees chart data; kongming caught that 'visual has numbers' must be phrased by visual type, not as a checkable fact.
- 60-word cap is soft prompt-side; no hard validator added — rejection budget is only 2 attempts and finish_reason=length rejects the whole response.
- Placeholder JSON comment kept neutral so intro/overview entries are not nudged toward figure demands.

## Trail

#251 → plans/260828-2123-task1-body-comment-data-grounding → PR #253 (feature 044bc48, release v0.0.57 3ca4748, merged 2cd9e9d into develop). 1124 tests pass, typecheck clean, code-review 0 blockers, 4 kongming advisory checkpoints all GO.

## Watch post-deploy

Sample Task 1 grading rejections for grounding compliance; watch for false missing-data flags on map/process essays; repo has no CI — run tests before next develop merge.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
