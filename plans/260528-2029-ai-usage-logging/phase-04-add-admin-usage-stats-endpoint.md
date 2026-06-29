---
phase: 4
title: "Add admin usage-stats endpoint"
status: done
priority: P2
effort: "2h"
dependencies: [1, 2, 3]
---

# Phase 4: Add admin usage-stats endpoint

## Overview

Create `GET /admin/usage-stats` endpoint that aggregates token usage by day and model, computes estimated cost using a static pricing map. Protected by auth guard (admin-only in future; for now any authenticated user can access).

## Requirements

- Functional: Return daily aggregated stats (totalTokens, promptTokens, completionTokens, estimatedCost, callCount) grouped by date and model
- Functional: Accept optional query params: `from` (ISO date), `to` (ISO date), `model` (filter)
- Non-functional: Use MongoDB aggregation pipeline for server-side computation

## Architecture

```
GET /admin/usage-stats?from=2026-05-01&to=2026-05-28&model=gpt-5.4-mini

Response:
{
  stats: [
    {
      date: "2026-05-28",
      model: "gpt-5.4-mini",
      callCount: 15,
      promptTokens: 12000,
      completionTokens: 8000,
      totalTokens: 20000,
      estimatedCostUsd: 0.0066
    }
  ],
  totals: {
    callCount: 150,
    totalTokens: 200000,
    estimatedCostUsd: 0.066
  }
}
```

Pricing config (static, in-code):
```ts
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "gpt-5.4-mini": { input: 0.15, output: 0.60 }, // per 1M tokens
};
```

## Related Code Files

- Create: `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts`
- Create: `apps/api/src/ai-usage-log/ai-usage-stats.service.ts`
- Create: `apps/api/src/ai-usage-log/model-pricing.ts`
- Modify: `apps/api/src/ai-usage-log/ai-usage-log.module.ts` — add controller + stats service
- Modify: `packages/contracts/src/index.ts` — export usage stats types
- Create: `packages/contracts/src/usage-stats-contracts.ts` — response schema

## Implementation Steps

1. Create `apps/api/src/ai-usage-log/model-pricing.ts`:
   - Export `MODEL_PRICING` map with per-1M-token pricing
   - Export `computeCost(model, promptTokens, completionTokens)` helper

2. Create `packages/contracts/src/usage-stats-contracts.ts`:
   - Zod schema for query params: `usageStatsQuerySchema` (from, to, model — all optional)
   - Response type: `UsageStatsResponse` with `stats[]` and `totals`

3. Create `apps/api/src/ai-usage-log/ai-usage-stats.service.ts`:
   - Inject `MONGO_DB`
   - Method `getStats(from?: Date, to?: Date, model?: string)`:
     - Build match stage with date range + optional model filter
     - Group by `{ date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, model: "$model" }`
     - Sum `promptTokens`, `completionTokens`, `totalTokens`, count calls
     - Sort by date desc
     - Compute `estimatedCostUsd` per row using `computeCost()`
     - Compute totals

4. Create `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts`:
   - `@Controller('admin')` with `@UseGuards(AuthGuard)`
   - `@Get('usage-stats')` — parse query with `usageStatsQuerySchema`, call service, return response

5. Update `ai-usage-log.module.ts`:
   - Add `AiUsageStatsService` to providers
   - Add `AiUsageStatsController` to controllers
   - Import `AuthModule` for guard

## Success Criteria

- [ ] `GET /admin/usage-stats` returns aggregated data
- [ ] Date range filtering works
- [ ] Model filtering works
- [ ] Cost computation matches pricing map
- [ ] Empty results return `{ stats: [], totals: { callCount: 0, totalTokens: 0, estimatedCostUsd: 0 } }`
- [ ] Endpoint protected by AuthGuard
- [ ] Typecheck passes

## Risk Assessment

- No admin role distinction yet — any authenticated user can access. Acceptable for personal project; add role guard when needed.
- Pricing map is hardcoded — if model changes, update the map. Cost computed at query-time so historical data stays correct.
