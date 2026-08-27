---
title: "Writing guide quality gap: Task 2 template echo, not a framework mismatch"
date: 2026-08-27
summary: "Investigated 2-question feedback (80c worse than 784): same framework verified; root cause is verbatim echo of the embedded JSON example in the task2 system prompt that structural validation cannot catch; planned A+B fix with read-gate template_echo detection, no version bump."
---

# Writing guide quality gap: Task 2 template echo, not a framework mismatch

## What happened
- Feedback: writing guide of question 6a16a00148e1713b2ca3780c (task2, causes/problems/solutions) much worse than 6a16a00148e1713b2ca37804 (task2, agree/disagree). Asked whether different frameworks were in use.
- Verified via code + live DB: NO framework difference. Same GUIDE_SCHEMA_VERSION 2026-08-16-v1, same fixed Task 2 five-section scaffold chosen purely by question.task, same DeepSeek deepseek-v4-flash pipeline, guides generated 4 minutes apart on 2026-08-27.
- Root cause: buildTask2System embeds a JSON shape example whose VALUES are everyday placeholder prose ("Nêu luận điểm chính bằng 1 cụm.", chain ["Noise levels rise sharply", ...]). The bad guide echoes these near-verbatim; validator checks structure only, so echo passed, cached, and serves. Sample-leak confirmed: the example chain string appears verbatim in BOTH guides.
- Incident's old dump record showed the legacy 4-section generic guide for the good question — cache gate already forces regeneration of such shapes under current framework.

## Decision
- Approach C (prompt neutralization + exact-match template_echo detection) advisory-reviewed with kongming: GO.
- Detection placed in the SHARED parse path (parseGeneratedWritingGuide) so isCachedWritingGuideCurrent auto-invalidates only echoed caches on read — explicit decision NOT to bump GUIDE_SCHEMA_VERSION (~700+ healthy questions would regenerate needlessly; bump stays a user cost decision after dry-run prevalence numbers).
- Threshold: any single template chain-string match OR >=2 distinct hint-string matches, normalization-only (no fuzzy similarity to avoid Vietnamese instructional-prose false positives).
- Prompt fix and validator must ship together: repair attempt re-renders the same system prompt containing the example.

## Next steps
- Plan: plans/260827-2035-writing-guide-template-echo-guard/plan.md (3 phases, ~10h + background backfill).
- GitHub issue ready to review: vinh19410/Ieltswritingaigrader#248.
- After ship: prewarm dry-run measures echo prevalence -> apply-mode backfill -> verify both reported questions serve topic-specific guides.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
