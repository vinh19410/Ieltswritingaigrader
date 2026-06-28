---
title: "Pre-seed 5000 IELTS Vocabulary Cache with GPT-4o-mini"
description: "Batch-generate 5000 IELTS vocabulary entries using OpenAI gpt-4o-mini and store in MongoDB vocabulary_cache collection"
status: pending
priority: P2
branch: "main"
tags: [vocabulary, seed, openai]
blockedBy: []
blocks: []
created: "2026-06-05T12:08:49.600Z"
createdBy: "ck:plan"
source: skill
---

# Pre-seed 5000 IELTS Vocabulary Cache with GPT-4o-mini

## Overview

Build a standalone TypeScript seed script that:
1. Reads a curated list of ~5000 IELTS words
2. Calls OpenAI gpt-4o-mini with the existing `buildVocabularyPrompt` function
3. Validates response with existing `vocabularyResultSchema`
4. Inserts into MongoDB `vocabulary_cache` collection
5. Handles rate limits, retries, progress tracking, and resume capability

## Cost Estimate

- ~475 input tokens + ~400 output tokens per word
- gpt-4o-mini pricing: $0.15/1M input, $0.60/1M output
- 5000 words × 2 directions (en-vi, vi-en) = 10,000 requests
- Total: ~$1.30 (input: $0.71, output: $2.40... wait)
- **Corrected**: 5000 words × 1 direction (en-vi only for English words) = 5000 requests
- Total: ~$0.66

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Prepare Word Lists](./phase-01-prepare-word-lists.md) | Pending | 1h |
| 2 | [Build Seed Script](./phase-02-build-seed-script.md) | Pending | 3h |
| 3 | [Execute and Monitor](./phase-03-execute-and-monitor.md) | Pending | 1h |

## Dependencies

- Requires `OPENAI_API_KEY` with gpt-4o-mini access
- Requires `MONGODB_URI` pointing to target database
- Existing vocabulary infrastructure: `buildVocabularyPrompt`, `vocabularyResultSchema`

## Key Decisions

- Direction: `en-vi` only (English word → Vietnamese definition). Vietnamese words (vi-en) can be added later.
- Model: `gpt-4o-mini` (not gpt-5.4-mini currently in prod) — cheaper for batch, same quality for this task
- Concurrency: 200 parallel requests (within 3500 RPM tier-2+ limit, ~5min total)
- Resume: track progress in a JSON file so script can restart from last checkpoint
