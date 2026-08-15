---
title: "Pre-seed Writing Guides for All Published Questions"
description: "Batch-generate writingGuide for all published questions so first-load is instant instead of triggering a 3–10s AI call on demand."
status: pending
priority: P1
branch: "main"
tags: [ai, writing-guide, seed, performance]
blockedBy: [260814-1108-writing-guide-task2-teacher-framework-scaffold]
blocks: []
created: "2026-06-08T09:52:18.316Z"
createdBy: "ck:plan"
source: skill
---

# Pre-seed Writing Guides for All Published Questions

## Overview

Currently `WritingGuideService.getOrGenerateGuide()` is lazy: the first user to open a question triggers an OpenAI call (3–10 s). Pre-seeding runs a one-off script that generates and caches `writingGuide` in MongoDB for every published question that doesn't have one yet, so all subsequent loads are cache hits.

## Token Estimate

| Item | Value |
|------|-------|
| Model | `gpt-5.4-mini` (same as production) |
| Input tokens / question | ~350 (prompt template + question data) |
| Output tokens / question | ~450 (4 sections JSON) |
| Total / question | ~800 tokens |
| Typical question count | ~100–200 |
| Estimated total | ~80k–160k tokens (~negligible cost) |

## Architecture

```
seed script (tsx)
  → MongoDB: fetch published questions WHERE writingGuide does NOT exist
  → OpenAI: buildPrompt(question) → gpt-5.4-mini → parse JSON
  → MongoDB: $set writingGuide { sections, generatedAt }
  → progress file: resume on failure
```

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Extract Prompt Builder](./phase-01-extract-prompt-builder.md) | Pending | 30m |
| 2 | [Build Seed Script](./phase-02-build-seed-script.md) | Pending | 1h |

## Dependencies

- Requires `OPENAI_API_KEY` and `MONGODB_URI` in `apps/api/.env`
- Depends on existing `writing_questions` collection with `published` documents
