---
title: "AI-Generated Writing Guide Per Question"
description: "Replace static writing guide with AI-generated content tailored to each question's prompt. Lazy generation on first access, cached in MongoDB to prevent repeated AI calls."
status: done
priority: P2
branch: "main"
tags: [ai, writing-guide, caching]
blockedBy: []
blocks: []
created: "2026-05-27T09:42:03.695Z"
createdBy: "ck:plan"
source: skill
---

# AI-Generated Writing Guide Per Question

## Overview

Currently the "Hướng dẫn viết bài" panel shows static, hardcoded advice based on task type. This plan replaces it with AI-generated guides tailored to each question's specific prompt. Generation is lazy (on first access) and cached in MongoDB to avoid repeated AI calls.

## Architecture

```
Frontend (WritingGuidePanel)
  → GET /writing-questions/:id/writing-guide
    → Service checks MongoDB for cached guide
      → If exists: return cached
      → If not: call AI → save to MongoDB → return
```

**Storage:** New `writingGuide` field on the `writing_questions` document containing the 4 generated sections + generation timestamp.

**AI Provider:** Google Gemini (already available via `google-genai` in skills venv; will use `@google/generative-ai` npm package in the API).

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [API Endpoint & AI Service](./phase-01-api-endpoint-ai-service.md) | Done |
| 2 | [Frontend Integration](./phase-02-frontend-integration.md) | Done |
| 3 | [Testing](./phase-03-testing.md) | Done |

## Dependencies

- Requires `GEMINI_API_KEY` env var in `apps/api/.env`
- Depends on existing `writing_questions` MongoDB collection

## Validation Log

### Validation Session 1 (2026-05-27)

| # | Topic | Decision | Rationale |
|---|-------|----------|-----------|
| 1 | Concurrency | No lock, accept duplicate calls | Worst case: 2 identical AI calls, second overwrites first. No data corruption. YAGNI. |
| 2 | AI Model | `gemini-2.0-flash` | Fast (~1-3s), cheap, sufficient quality for structured Vietnamese writing advice. |
| 3 | Guide language | Vietnamese with English IELTS terms | Match current static guide style: Vietnamese explanations, English section titles (Introduction, Overview, Body 1, etc.) |
| 4 | Cache invalidation | No regeneration mechanism | YAGNI — manually delete `writingGuide` field in MongoDB if needed. No TTL, no force-regenerate param. |

### Verification Results
- **Tier:** Standard (3 phases)
- **Claims checked:** 8
- **Verified:** 7 | **Failed:** 0 | **Unverified:** 1

#### Notes
- TanStack Query is NOT installed (only TanStack Router) → Phase 2 must use `useEffect` + state, not `useSuspenseQuery`
- `packages/contracts/src/writing-question-contracts.ts` confirmed at correct path
- `MONGO_DB` injection pattern confirmed in existing service
- `WritingQuestionsModule` structure confirmed — adding provider is straightforward

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03
- Decision deltas checked: 4
- Reconciled stale references: 1 (TanStack Query mention in phase-02)
- Unresolved contradictions: 0
