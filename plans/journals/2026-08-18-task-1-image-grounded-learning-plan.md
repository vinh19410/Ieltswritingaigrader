---
title: Task 1 image-grounded learning plan
date: 2026-08-18
summary: "Plan B: vision inventory then Flash for T1 guide/colloc/essay; red-team lock 6 freshness stamp"
---

# Task 1 image-grounded learning plan

## What happened
User reported map question 6a156b2648e1713b2ca370c6: writing guide, collocations, sample essay unrelated to the image. Live image = ancient house/temple/stadium/toilet/palace/sea. Live essay invents warehouse/kiln/visitor centre.

Root cause: official DeepSeek flatten image_url to URL string; colloc text-only; cache stamps ignore pixels. Aug 17 lock #4 kept 3 surfaces on Flash.

## Decision
Approach B (kongming GO): one luna vision inventory persisted by imageContentHash; 3 Flash surfaces read inventory text. Hold lock #4. Fail-closed T1 image. No global version bump.

Red-team accepted: presence-only freshness unlocks poisoned caches — each surface must stamp visualContentHash. T1 essay no fallback độc. CAS tightened. Admin validity AND inventory.

Rejected: reopen lock #8 (public lazy vision), serialize injection (existing), watermark hook, warehouse denylist.

## Next steps
`/ak:cook --advice /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260818-1218-task-1-image-grounded-learning-content/plan.md`

Do not cook parallel with 260818-1204-fix-writing-guide-english-leak on writing-guide.service.ts.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
