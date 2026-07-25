---
phase: 7
title: "Resend delivery bounce webhooks"
status: deferred
priority: P2
effort: "6h"
dependencies: [4]
---

# Phase 7: Resend delivery bounce webhooks

> Deferred to a follow-up issue. Enabling raw body parsing carries regression risk for the
> multipart `grading/from-file` route, and delivery tracking is not required for the server PDF
> cutover to work.

## Overview

Nhận Resend webhook (delivered/bounced/failed/complained), verify chữ ký, cập nhật `grading_email_sends` delivery status.

## Context Links

- Send path: `apps/api/src/notification/notification.service.ts`
- Send log: `grading_email_sends` in `grading-email.service.ts`
- Webhook pattern: `apps/api/src/payment/sepay-public-webhook.controller.ts`
- Docs: https://resend.com/docs/webhooks/verify-webhooks-requests

## Requirements

- Functional: public `POST /webhooks/resend` verifies signature on **raw body**
- Functional: map events to send-log by Resend email id / messageId
- Non-functional: idempotent event processing; ignore unknown types

## Architecture

```text
Resend → POST /webhooks/resend
  → verify svix headers + RESEND_WEBHOOK_SECRET
  → switch type email.delivered|bounced|failed|complained
  → update grading_email_sends { deliveryStatus, deliveryUpdatedAt, bounce? }
```

## Related Code Files

- Create: `apps/api/src/notification/resend-webhook.controller.ts` (+ service)
- Modify: `notification.module.ts`, `app.module.ts` routing
- Modify: `grading_email_sends` schema usage / indexes on `messageId`
- Modify: `.env.example` (`RESEND_WEBHOOK_SECRET`)
- Modify: deployment docs / runbook for webhook URL behind Caddy
- Tests: valid/invalid signature; duplicate event; unknown type

## Implementation Steps

1. Enable Nest `rawBody: true` (or equivalent route middleware) so Svix verification sees unmodified bytes — today `main.ts` creates the app with no raw body (`apps/api/src/main.ts:17`). Keep change additive; regression-test multipart `grading/from-file` + JSON grading.
2. Implement verify via Resend SDK or Svix.
3. Persist delivery fields on send-log; index `messageId`.
4. Subscribe events in Resend dashboard (ops step documented).
5. Unit tests with fixture payloads from Resend docs.

## Success Criteria

- [ ] Invalid signature → 401/400; no DB write.
- [ ] delivered/bounced updates matching send-log row.
- [ ] Duplicate webhook does not error hard (idempotent).
- [ ] Ops runbook lists endpoint + secret + event types.

## Risk Assessment

- Raw body parsing conflicts with Nest defaults — isolate middleware carefully.
- messageId vs email_id mismatch — store both at send time if Resend returns both.

## Security Considerations

- Fail closed on verify.
- No user PII in webhook logs beyond what Resend already sends; avoid logging full payload in prod info logs.
