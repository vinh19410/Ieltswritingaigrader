---
title: "Vocabulary Lookup Feature"
description: "Implement real vocabulary lookup with OpenAI + MongoDB cache for IELTS writing context"
status: pending
priority: P2
branch: "main"
tags: [feature, ai, vocabulary]
blockedBy: []
blocks: []
created: "2026-06-05T08:18:53.469Z"
createdBy: "ck:plan"
source: skill
---

# Vocabulary Lookup Feature

## Overview

Replace hardcoded vocabulary panel UI with a functional lookup system. User enters a word → FE calls POST /vocabulary/lookup → BE checks MongoDB `vocabulary_cache` → cache miss triggers OpenAI to generate IELTS-context vocabulary data → saves to DB → returns structured result.

**Key decisions:**
- Data source: OpenAI (gpt-5.4-mini) generating full IELTS context
- Cache: Global MongoDB collection — once generated, any user gets instant result
- Quota: Unlimited, no rate limiting
- Language: Vietnamese-primary mixed output
- Direction: en-vi / vi-en (tabs already exist in UI)

**Out of scope:** per-user history, pre-seed words, streaming, audio pronunciation

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Contracts & Shared Types](./phase-01-contracts-shared-types.md) | Pending | 30min |
| 2 | [Backend API Module](./phase-02-backend-api-module.md) | Pending | 2h |
| 3 | [Frontend Integration](./phase-03-frontend-integration.md) | Pending | 1.5h |

## Dependencies

None — self-contained feature using existing OpenAI + MongoDB infrastructure.
