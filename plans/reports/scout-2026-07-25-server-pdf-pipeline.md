# Scout: Server PDF pipeline baseline

Date: 2026-07-25
Source: [Khảo sát pipeline PDF hiện tại](03b48801-9e38-43d1-8b2d-45b559f57891)

## Summary

PDF email đã ship (client html2canvas/jspdf → multipart `POST /grading/email-pdf` → Resend). Server chưa render PDF. Full Test chỉ ghép ở browser. Redis còn payment/leaderboard; BullMQ đã gỡ. Không Resend webhook.

## Current owners

| Concern | Path | Notes |
|---------|------|-------|
| PDF model | `apps/web/src/app/components/grading-result-pdf-export-model.ts` | Pure builders |
| Render/download | `apps/web/src/app/components/grading-result-pdf-export.ts` | html2canvas-pro + jspdf |
| Email CTA | `apps/web/src/app/components/grading-result-email-button.tsx` | uploads bytes |
| Auto-email | `apps/web/src/app/components/use-grading-result-auto-email.ts` | same upload path |
| API email | `apps/api/src/grading/grading.controller.ts` + `grading-email.service.ts` | multipart, ownership, daily cap, idempotency |
| Resend | `apps/api/src/notification/notification.service.ts` | no webhook |
| Contracts | `packages/contracts/src/grading-email-contracts.ts` | response-only |

## Blockers for server rebuild

1. Full Test: no durable pair/session id; UI picks one `submissionId` for combined PDF.
2. Essay snapshot lacks `question.title` / `imageUrl` parity with client Zustand model.
3. `fullEssayRewrite` only after rewrite call — PDF may omit improved essay if not generated.
4. Current Alpine API image has no Chromium; Playwright official images are Debian/Ubuntu, not Alpine-native.
5. No shared object-storage service for PDF bytes (S3 SDK only in watermark CLI).
6. Prior spike `plans/reports/spike-server-pdf-email-2026-07-25.md` rejected Chromium; user now overrides via SCOPE EXPANSION.

## Overlap

- `plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email/` completed — historical, not blocker.
- `plans/260628-1353-remove-bullmq-redis/` phases done — do not reintroduce BullMQ without explicit justification.
- Pending plan `260707-1543-grading-feedback-improvements` superseded; no file overlap with PDF pipeline.

## Unresolved questions

None from scout; design fork = Chromium vs pure PDF renderer + queue shape.
