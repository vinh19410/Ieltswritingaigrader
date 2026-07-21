---
phase: 1
title: "Create ai-usage-log module"
status: done
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Create ai-usage-log module

## Overview

Create a standalone NestJS module with a service that inserts usage log documents into the `ai_usage_logs` collection. This service will be injected into any service that calls OpenAI.

## Requirements

- Functional: Log every AI call with userId, type, referenceId, model, token counts, latency
- Non-functional: Fire-and-forget insert (don't block the response), handle insert failures gracefully with Logger.warn

## Architecture

```
AiUsageLogModule (exports AiUsageLogService)
  └── AiUsageLogService
        └── db.collection('ai_usage_logs').insertOne(...)
```

Document schema:
```ts
{
  userId: string;
  type: "grading" | "writing_guide";
  referenceId: ObjectId;       // essayId or questionId
  model: string;
  promptTokens: number;        // 0 if failed before response
  completionTokens: number;    // 0 if failed before response
  totalTokens: number;         // 0 if failed before response
  latencyMs: number;
  success: boolean;
  error?: string;              // error message/type if failed
  createdAt: Date;
}
```

## Related Code Files

- Create: `apps/api/src/ai-usage-log/ai-usage-log.module.ts`
- Create: `apps/api/src/ai-usage-log/ai-usage-log.service.ts`
- Create: `apps/api/src/ai-usage-log/ai-usage-log.types.ts`
- Modify: `apps/api/src/database/ensure-indexes.service.ts` — add indexes for `ai_usage_logs`

## Implementation Steps

1. Create `apps/api/src/ai-usage-log/ai-usage-log.types.ts` with:
   - `AiUsageType` union type: `"grading" | "writing_guide"`
   - `AiUsageLogEntry` interface matching the document schema above (includes `success` + optional `error`)
   - `LogAiUsageParams` interface (input to the service method, without `createdAt`)

2. Create `apps/api/src/ai-usage-log/ai-usage-log.service.ts`:
   - Inject `MONGO_DB`
   - Method `logUsage(params: LogAiUsageParams): void` — fire-and-forget insertOne with `createdAt: new Date()`
   - Catch insert errors with `Logger.warn` (never throw)

3. Create `apps/api/src/ai-usage-log/ai-usage-log.module.ts`:
   - Import `DatabaseModule`
   - Provide + export `AiUsageLogService`

4. Add indexes in `ensure-indexes.service.ts`:
   - `{ userId: 1, createdAt: -1 }` — user history queries
   - `{ createdAt: -1, model: 1 }` — admin aggregation by date/model

## Success Criteria

- [ ] `AiUsageLogService` injectable and exported from module
- [ ] Fire-and-forget insert does not block caller
- [ ] Insert failures logged as warnings, never thrown
- [ ] Indexes created on module init
- [ ] Typecheck passes

## Risk Assessment

- Fire-and-forget means a crash between insert and ack loses the log — acceptable for analytics (not billing-critical)
