---
title: "Email Lead Capture Feature"
description: "Collect visitor emails at two trigger points: post-grading results and quota-blocked wall. Store in MongoDB email_leads collection."
status: completed
priority: P1
branch: "develop"
tags: [marketing, lead-capture]
blockedBy: []
blocks: []
created: "2026-06-15T06:07:00.452Z"
createdBy: "ck:plan"
source: skill
---

# Email Lead Capture Feature

## Overview

Capture email leads from unauthenticated visitors at two high-intent moments:
1. **Post-grading** — after receiving grading results, show a one-time modal: "Lưu kết quả + nhận tips IELTS hàng tuần"
2. **Quota blocked** — when free limit hit, show inline email form: "Nhận nhắc nhở khi quota reset ngày mai"

Leads stored in MongoDB `email_leads` collection. No auth required. Suppressed via localStorage after first submission so it doesn't re-show.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [API email-leads module](./phase-01-api-email-leads-module.md) | Pending |
| 2 | [Frontend EmailCaptureModal + integration](./phase-02-frontend-emailcapturemodal-integration.md) | Pending |

## Key Constraints
- No auth required — endpoint is public
- Dedup by email (upsert, not duplicate insert)
- localStorage key `wb_email_captured` suppresses modal after first submit
- Rate-limited by existing ThrottlerGuard
