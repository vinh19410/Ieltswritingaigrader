# Brainstorm: Leaderboard Ranking Criteria

## Problem Statement

Triển khai leaderboard cho WriteBuddy IELTS Writing AI Grader. Cần xác định tiêu chí xếp hạng, phạm vi, và cách hiển thị phù hợp với context luyện IELTS writing.

## Requirements

| Item | Decision |
|------|----------|
| Data source | Band score từ `grading_results` (đã có) |
| Tabs | Highest Band, Most Improved, Most Active |
| Time filters | Weekly / Monthly / All-time |
| Scope filters | Global, Task 1, Task 2 |
| Identity | Display name + avatar từ Clerk |
| Min threshold | 3 bài graded mới xuất hiện trên leaderboard |
| Caching | Redis TTL 5 phút (Redis đã có cho quota system) |

## Evaluated Approaches

### A: Real-time Aggregation + Redis Cache (CHOSEN)

- Mỗi request chạy MongoDB aggregation pipeline, cache kết quả trong Redis 5 phút
- Pros: luôn accurate, không thêm collection/cron, đơn giản, dễ migrate lên B sau
- Cons: aggregation heavy nếu user base lớn (mitigated bằng cache + indexes)

### B: Materialized Snapshots (Rejected)

- Pre-compute leaderboard vào collection riêng, recompute mỗi 15 phút
- Pros: read cực nhanh
- Cons: thêm complexity (cron, stale data 15 phút), overkill cho scale hiện tại

## Final Design

### Ranking Logic

| Tab | Metric | Calculation |
|-----|--------|-------------|
| Highest Band | Best overallBand trong window | `MAX(overallBand)` per user |
| Most Improved | Band improvement trong window | `last(overallBand) - first(overallBand)` per user |
| Most Active | Submission count trong window | `COUNT(grading_results)` per user |

### API Endpoint

```
GET /leaderboard?tab=highest_band|most_improved|most_active
                &period=weekly|monthly|all_time
                &task=all|task1|task2
                &limit=20&skip=0
```

Response shape:
```json
{
  "entries": [
    { "rank": 1, "userId": "...", "displayName": "...", "avatarUrl": "...", "value": 7.5, "totalSubmissions": 12 }
  ],
  "currentUser": { "rank": 45, "value": 6.5, "totalSubmissions": 8 } | null,
  "total": 150
}
```

### Indexes Needed

```
grading_results: { gradedAt: -1, userId: 1 }
essays: { _id: 1, task: 1 }
```

### Eligibility Rule

User cần >= 3 bài graded (trong time window cho weekly/monthly, overall cho all-time) để xuất hiện.

### Caching Strategy

- Redis key pattern: `leaderboard:{tab}:{period}:{task}:{page}`
- TTL: 300 seconds (5 phút)
- Invalidation: TTL-based only (không cần manual invalidation)

### Frontend

- Replace "Coming soon" placeholder tại `/leaderboard` route
- Tab navigation: Highest Band | Most Improved | Most Active
- Filters: period dropdown + task type toggle
- Table: rank, avatar, name, metric value, submissions count
- Highlight current user row
- Pagination: 20 per page

## Implementation Considerations

- Clerk `users.getUser()` hoặc batch API để resolve display name/avatar — cache user info riêng (TTL dài hơn, 1 giờ)
- "Most Improved" cần ít nhất 2 submissions trong window, ngược lại improvement = 0
- Task filter cần join `essays` collection qua `essayId` trong aggregation
- Consider adding `task` field trực tiếp vào `grading_results` để tránh join (denormalization)

## Risks

| Risk | Mitigation |
|------|-----------|
| Aggregation chậm khi data lớn | Redis cache + proper indexes |
| Clerk API rate limit khi resolve nhiều users | Cache user info riêng, batch requests |
| Gaming: spam submit low-effort essays | Min 3 bài threshold; Most Active ít giá trị hơn Highest Band |
| Privacy concerns | Dùng Clerk public profile (user tự quản lý) |

## Touchpoints (Files to Modify/Create)

- `apps/api/src/leaderboard/` — new NestJS module (controller, service)
- `packages/contracts/src/leaderboard-contracts.ts` — Zod schemas
- `apps/web/src/routes/_app/leaderboard.tsx` — replace placeholder
- `apps/api/src/database/ensure-indexes.service.ts` — add new indexes

## Next Steps

Chuyển sang `/ck:plan` để tạo implementation plan chi tiết theo phases.
