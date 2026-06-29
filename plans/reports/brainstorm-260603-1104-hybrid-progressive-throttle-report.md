# Brainstorm: Hybrid Progressive Throttle

## Problem

Gói Student 59,000đ/tháng quảng cáo "chấm bài không giới hạn" nhưng cần bảo vệ khỏi spam/abuse (copy-paste essay từ internet) và kiểm soát chi phí AI (gpt-4.1-mini ~$0.004/lần chấm).

## Requirements

- **Spam protection**: chặn bot/copy-paste liên tục
- **Cost control**: đảm bảo margin dương tại 59,000đ/tháng
- **UX**: user thật không bị ảnh hưởng; spammer vẫn cho submit nhưng queue chậm
- **Config**: dynamic từ MongoDB, thay đổi runtime không cần deploy

## Evaluated Approaches

| Approach | Verdict |
|---|---|
| Inline delay (sleep trước OpenAI call) | Rejected — HTTP timeout risk, UX tệ khi delay >30s |
| Full async (mọi request đều queue) | Rejected — user bình thường cũng phải poll, over-engineering |
| **Hybrid Progressive Throttle** | **Chosen** — instant cho normal, queue cho spammer |

## Chosen Solution: Hybrid Progressive Throttle

### Flow

```
count ≤ instantLimit (8)  → sync grading → instant result
instantLimit < count ≤ dailySoftCap (20) → BullMQ delayed job → FE poll
count > dailySoftCap (20) → reject
```

### Architecture

- `throttle_config` MongoDB collection — per-plan dynamic config
- `ThrottleGuard` replaces `QuotaGuard` — decides instant/queue/reject
- `GradingQueue` — BullMQ queue with Redis
- `GradingWorker` — processes delayed jobs
- `GET /grading/:jobId` — FE poll endpoint
- FE: show "đang chấm" state + poll when queued

### Config Schema

```json
{
  "plan": "student",
  "instantLimit": 8,
  "dailySoftCap": 20,
  "cooldownMinutes": 3,
  "enabled": true
}
```

### Response Shapes

- `{ status: "completed", result }` — instant
- `{ status: "queued", jobId, estimatedWaitMinutes }` — delayed
- `{ status: "rejected", code: "DAILY_LIMIT_REACHED", resetAt }` — hard cap

### Infra

- BullMQ + Redis (Upstash serverless for prod)
- MongoDB `throttle_config` collection for dynamic config

## Risks

- Redis dependency added (mitigate: Upstash free tier for dev, paid for prod)
- FE needs new polling logic (mitigate: simple interval, stop when result ready)
- Breaking change to grading response shape (mitigate: wrap existing response in `{ status: "completed", result }`)

## Success Metrics

- 99% of real users never see "queued" state
- Spammers capped at ~$2.4/month max (20 × 30 × $0.004)
- Config changeable without deploy

## Next Steps

Create implementation plan with phases: BE throttle + queue → FE polling → config admin → monitoring.
