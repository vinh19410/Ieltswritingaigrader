---
title: "AI-Generated Drills with Gamification"
description: "Transform static drill prototype into AI-powered adaptive learning system with spaced repetition and gamification"
status: pending
priority: P1
branch: "main"
tags: [drills, ai, gamification, spaced-repetition]
blockedBy: []
blocks: []
created: "2026-06-01T06:48:59.711Z"
createdBy: "ck:plan"
source: skill
---

# AI-Generated Drills with Gamification

## Overview

Replace the hardcoded 5-question drill prototype with a full adaptive learning system. AI generates exercises from user's actual grading errors, persists them as a growing question bank, and serves them via SM-2 spaced repetition. Full gamification (XP, levels, streaks, badges, leaderboard) drives engagement.

## Key Decisions

- **AI Provider**: Same OpenAI instance used for grading (gpt-5.4-mini)
- **Drill trigger**: Auto-generate after grading if category has insufficient drills; reuse cached otherwise
- **Exercise types**: MCQ, Fill-in-the-blank, Error correction (rewriting dropped — requires AI evaluation per answer)
- **Drill sharing**: Public pool — all generated drills available to all users
- **Leaderboard identity**: Clerk display name + avatar
- **Spaced repetition**: SM-2 algorithm
- **Gamification**: Daily streak, XP/levels, badges, leaderboard
- **Storage**: MongoDB (same DB as grading)

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Contracts and Database Schema](./phase-01-contracts-and-database-schema.md) | Pending | 4h |
| 2 | [Backend Drill Generation Service](./phase-02-backend-drill-generation-service.md) | Pending | 6h |
| 3 | [Backend Progress and Gamification APIs](./phase-03-backend-progress-and-gamification-apis.md) | Pending | 6h |
| 4 | [Frontend Drill UI Refactor](./phase-04-frontend-drill-ui-refactor.md) | Pending | 8h |
| 5 | [Frontend Gamification UI](./phase-05-frontend-gamification-ui.md) | Pending | 6h |
| 6 | [SM-2 Spaced Repetition Integration](./phase-06-sm-2-spaced-repetition-integration.md) | Pending | 4h |
| 7 | [Integration Testing and Polish](./phase-07-integration-testing-and-polish.md) | Pending | 4h |

## Dependencies

- Requires existing grading system (completed)
- Requires Clerk auth (completed — userId available)
- No cross-plan blockers

## Context

- Brainstorm report: `plans/reports/brainstorm-260601-1331-drills-feature-design-report.md`
- Current drill UI: `apps/web/src/app/components/DrillExercises.tsx`
- Grading service: `apps/api/src/grading/grading.service.ts`
- Contracts: `packages/contracts/src/grading-contracts.ts`
