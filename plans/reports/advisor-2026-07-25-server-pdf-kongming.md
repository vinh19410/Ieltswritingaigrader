# Advisory: server PDF SCOPE EXPANSION

Date: 2026-07-25  
Source: [advice: chốt scope expansion](a4de476b-0170-4f0a-b15e-e06643caa0a6)

## Verdict

**GO có điều kiện** nếu chọn Chromium: renderer **bắt buộc** container riêng, `mem_limit`, concurrency 1, timeout, restart browser định kỳ. Không tách → **NO-GO**.

Nếu chọn `@react-pdf` in-API: GO không cần worker Chromium; chấp nhận template mới / drift visual; vẫn cần concurrency cap + R2 + webhook.

## Rủi ro #1

OOM-kill VPS chung (API+Mongo+Redis) khi render đồng thời — severity product-down.

## Guardrails (Chromium path)

- Separate compose service; mem/pids limits
- `javaScriptEnabled: false`; block egress via `page.route`
- Embed Noto Sans + IPA-capable fonts; visual fixtures
- Bounded queue depth; observability before 100% download rollout
- Measure free RAM on VPS before go-live

## Prefer

- SSR same `GradingResultPrintReport` over second template
- Keep email idempotency/cap code
- Email path burn-in before download cutover
- Client fallback one release

## Alternative

Mongo+schedule instead of BullMQ if wanting to avoid reversing `260628-1353`.
