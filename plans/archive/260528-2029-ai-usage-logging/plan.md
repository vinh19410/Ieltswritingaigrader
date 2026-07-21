---
title: "AI Usage Logging"
description: "Track token usage and latency for every OpenAI API call (grading + writing guide), store in ai_usage_logs collection, expose admin stats endpoint"
status: done
priority: P1
branch: "main"
tags: [ai, observability, cost-tracking]
blockedBy: [260528-1249-clerk-auth-integration]
blocks: []
created: "2026-05-28T13:30:51.306Z"
createdBy: "ck:plan"
source: skill
---

# AI Usage Logging

## Overview

Sub-project 2 from the Student History & Usage Tracking brainstorm. Creates an `ai_usage_logs` MongoDB collection and a reusable NestJS service that logs token usage (prompt/completion/total), model, latency, and reference context for every OpenAI call. Integrates into both `GradingService` and `WritingGuideService`, then exposes a `GET /admin/usage-stats` aggregation endpoint.

Key design decisions (from brainstorm):
- Store raw token counts only; compute cost at query-time using a static pricing map
- Separate `ai_usage_logs` collection for clean aggregation
- No new dependencies needed — uses existing `mongodb` driver + `openai` SDK response `usage` field

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Create ai-usage-log module](./phase-01-create-ai-usage-log-module.md) | Done |
| 2 | [Integrate logging into grading service](./phase-02-integrate-logging-into-grading-service.md) | Done |
| 3 | [Integrate logging into writing-guide service](./phase-03-integrate-logging-into-writing-guide-service.md) | Done |
| 4 | [Add admin usage-stats endpoint](./phase-04-add-admin-usage-stats-endpoint.md) | Done |

## Dependencies

- Requires Clerk auth (Sub-project 1) completed — userId available on requests
- OpenAI SDK v5 `response.usage` field provides token counts
