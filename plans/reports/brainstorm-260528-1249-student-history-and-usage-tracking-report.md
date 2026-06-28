# Brainstorm: Student History & AI Usage Tracking

## Problem Statement

Cần lưu lại lịch sử làm bài của học viên, track token usage/cost mỗi lần gọi AI API, phục vụ analytics (student progress + cost monitoring).

## Current State

- MongoDB raw driver, no ORM
- Collections: `essays`, `grading_results`, `writing_questions`
- No user system, no auth
- OpenAI SDK v5 (response includes `usage` field)
- No token/cost tracking

## Decisions Made

| Decision | Choice | Rationale |
|----------|--------|-----------|
| User system | Clerk (Free tier) | Hosted auth, React SDK, no password management, 10k MAU free |
| Token storage | Separate `ai_usage_logs` collection | Clean separation, easy aggregation, tracks all AI calls |
| Cost calculation | Store tokens only, compute cost at query-time | Flexible when pricing changes |
| Analytics scope | Cost dashboard + student progress | Full visibility for both admin and student |
| Decomposition | 3 sequential sub-projects | Auth → Logging → Analytics |

## Architecture

### Sub-project 1: Auth (Clerk)

**Frontend:**
- `@clerk/clerk-react` — ClerkProvider, SignIn, SignUp, useUser()
- Protected routes via TanStack Router guards
- Attach Clerk JWT to API requests (Bearer token)

**Backend:**
- `@clerk/backend` — verify JWT in NestJS Guard
- Extract userId from token, inject into request context
- Add `userId` field to `essays` + `grading_results`

### Sub-project 2: AI Usage Logging

**New collection: `ai_usage_logs`**
```
{
  _id: ObjectId,
  userId: string,
  type: "grading" | "writing_guide",
  referenceId: ObjectId,
  model: string,
  promptTokens: number,
  completionTokens: number,
  totalTokens: number,
  latencyMs: number,
  createdAt: Date
}
```

**Pricing config** (not persisted, computed at read-time):
```ts
const MODEL_PRICING = {
  "gpt-5.4-mini": { input: 0.15, output: 0.60 } // per 1M tokens
}
```

### Sub-project 3: Analytics

**Student progress:**
- `GET /users/me/history` — submissions list with scores
- `GET /users/me/stats` — avg band, improvement trend, total submissions
- Dashboard page with Recharts

**Cost analytics (admin):**
- `GET /admin/usage-stats` — tokens/cost by day/model
- MongoDB aggregation pipeline on `ai_usage_logs`

## Build Order

```
[1] Auth (Clerk) → [2] Usage Logging → [3] Analytics
```

## Risks

- Clerk free tier limit (10k MAU) — sufficient for personal project
- OpenAI pricing changes — mitigated by computing cost at query-time
- No migration tool for MongoDB — schema changes are additive (new fields nullable)

## Next Steps

Create implementation plan for Sub-project 1: Clerk Auth Integration.
