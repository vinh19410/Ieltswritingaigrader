---
phase: 3
title: "Integrate logging into writing-guide service"
status: done
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 3: Integrate logging into writing-guide service

## Overview

Wire `AiUsageLogService` into `WritingGuideService` to log token usage and latency for writing guide generation calls.

## Requirements

- Functional: Every writing guide AI call (success AND failure) logs usage with type `"writing_guide"`, referenceId = questionId (as ObjectId)
- Functional: Failed calls log with `success: false`, `error: <message>`, tokens = 0
- Non-functional: Only log when AI is actually called (skip when cached guide exists)

## Related Code Files

- Modify: `apps/api/src/writing-questions/writing-questions.module.ts` — import `AiUsageLogModule`
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts` — inject `AiUsageLogService`, capture response.usage, measure latency, call `logUsage()`

## Implementation Steps

1. In `writing-questions.module.ts`: add `AiUsageLogModule` to imports array

2. In `writing-guide.service.ts`:
   - Inject `AiUsageLogService` in constructor
   - In `generateWithAI()` method:
     - Record `startTime = Date.now()` before `openai.chat.completions.create`
     - Capture full `response` (not just text) to access `response.usage`
     - On success: compute `latencyMs`, call `logUsage({ userId: 'system', type: 'writing_guide', referenceId: question._id, model: 'gpt-5.4-mini', promptTokens, completionTokens, totalTokens, latencyMs, success: true })`
     - On failure: wrap call in try/catch, log with `success: false, error: err.message`, tokens = 0, re-throw
   - Pass `questionId` string into `generateWithAI()` method signature (currently only receives `question` doc — extract `_id`)

3. Note: Writing guide generation is not user-initiated per-request (it's cached per question). Use `userId: 'system'` since there's no specific user context in the generation path. If a userId is available from the request context in the future, it can be passed through.

## Success Criteria

- [ ] Writing guide generation logs usage to `ai_usage_logs` on both success and failure
- [ ] Cached guide hits do NOT create log entries
- [ ] Failed calls log with `success: false` and error message
- [ ] Latency accurately reflects OpenAI round-trip
- [ ] Existing writing guide behavior unchanged
- [ ] Typecheck passes

## Risk Assessment

- `userId` not available in writing guide context — using `'system'` placeholder is acceptable since this is a shared resource generation, not per-user
