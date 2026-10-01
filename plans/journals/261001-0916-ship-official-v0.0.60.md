---
title: Ship develop → main — v0.0.60
date: 2026-10-01
summary: "Promote develop → main v0.0.60: Discord notification khi có user Clerk mới đăng ký (issue #262, PR #263). Endpoint public POST /clerk-webhook verify Svix fail-closed qua verifyWebhook (@clerk/backend/webhooks) với CLERK_WEBHOOK_SECRET tường minh, chỉ xử lý user.created, gửi best-effort tới DISCORD_WEBHOOK_URL. Pre-landing review bắt 2 lỗi critical đã sửa trong release: created_at epoch ms bị nhân 1000 (ra năm 54383, fixture giây che lỗi) và log err.message có thể lộ Discord webhook token. Validation: 1539/1539 test, build+typecheck 8/8."
---

# Ship: develop → main — v0.0.60

**Date**: 2026-10-01 09:16
**Severity**: High (2 lỗi critical bắt được trước khi lên prod)
**Component**: apps/api `notification/` (`clerk-webhook.controller.ts`, `notification.service.ts`), `apps/api/src/main.ts` (rawBody)
**Status**: Resolved (ship chính thức, đóng issue #262; việc operator sau deploy còn treo, xem Next Steps)

---

## What Ships

Promote develop → main, bump 0.0.59 → 0.0.60, đóng issue #262 (PR #263):

- **Endpoint public `POST /clerk-webhook`** (`apps/api/src/notification/clerk-webhook.controller.ts`): verify Svix fail-closed qua `verifyWebhook` (`@clerk/backend/webhooks`) với `CLERK_WEBHOOK_SECRET` truyền tường minh. Thiếu/sai chữ ký hoặc secret rỗng → 401.
- Chỉ xử lý `user.created`; event khác → 200 no-op.
- `rawBody: true` trong `main.ts` (Svix cần body gốc để verify).
- Gửi best-effort tới `DISCORD_WEBHOOK_URL` (dùng chung kênh deploy): timeout 5s, `allowed_mentions: { parse: [] }`, field sanitize + bọc inline code.

## The Tricky Bit: 2 lỗi critical suýt lên prod

Cả hai đều lọt qua test xanh. Chỉ pre-landing review mới bắt được. Đó mới là phần đáng sợ.

**1. Năm 54383.** Clerk gửi `created_at` dạng epoch **milliseconds**, code nhân thêm 1000 như thể là giây → dòng "Created" trong Discord ra năm 54383. Test vẫn pass vì fixture dùng giây — fixture chỉ lặp lại đúng giả định sai của code. Lỗi bắt nguồn từ spec plan phase-01; code và test đều được viết theo spec đó nên chẳng ai cãi ai. Nếu mù quáng chuyển sang `new Date(x)` mà gặp giá trị ngoài range, `toISOString()` ném `RangeError` → 500 → Svix retry vô hạn. Lỗi đơn vị suýt thành retry storm.

**2. Token vào docker logs.** Nhánh catch log `err.message`. Nếu ai đó set `DISCORD_WEBHOOK_URL` thiếu scheme, fetch ném:

```
Failed to parse URL from discord.com/api/webhooks/<id>/<TOKEN>
```

→ webhook token nằm nguyên trong docker logs. Một typo của operator là đủ lộ secret.

## Fix

- `formatClerkTimestamp(epochMs)` dùng `new Date(epochMs)`; giá trị ngoài range → `'khong ro'` thay vì throw. Fixture đổi sang `1760000000000`, thêm regression test.
- Log lỗi fetch chỉ in `err.name`. Thêm test assert log không chứa token hay `discord.com`.

## Validation

- `pnpm test:ci` exit 0: unit **1539/1539** (api 1153 gồm 22 test mới, web 258, contracts 128).
- Deploy-workflow contract pass; turbo build + typecheck **8/8**.

## Decisions

- Fail-closed: secret rỗng = 401, không bao giờ "bỏ qua verify cho tiện".
- Discord là best-effort: lỗi gửi không làm webhook trả lỗi (tránh Svix retry vì Discord chập chờn).
- Timestamp không parse được → hiển thị `'khong ro'`, không throw — một dòng thông báo xấu còn hơn retry vô hạn.

## Risks / Informational (không chặn)

- Không dedupe theo `svix-id` → có thể tin trùng khi Svix retry.
- Discord 429 bị drop, không retry.
- PII (email/tên) gửi sang Discord — cần xác nhận ai có quyền xem kênh deploy. Email cắt 64 ký tự.
- Chưa test wiring provider `CLERK_WEBHOOK_VERIFIER` và route/raw body trong `main.ts`.

## Lessons Learned

Fixture test lặp lại giả định của code/spec thì không bao giờ bắt được lỗi đơn vị. Lấy fixture từ payload mẫu thật của provider (Clerk docs / "Send test event"), không tự bịa. Và: không log `err.message` của bất cứ thứ gì chạm tới URL chứa secret.

## Next Steps (operator, sau deploy)

1. Set `CLERK_WEBHOOK_SECRET` + `DISCORD_WEBHOOK_URL` trên VPS.
2. Recreate container API pinned image.
3. Đăng ký `https://api.writebuddy.io.vn/clerk-webhook` (event `user.created`) trong Clerk Dashboard.
4. "Send test event" → kiểm tra dòng Created hiển thị đúng năm.

Chi tiết: `docs/docker-hub-vps-deploy-runbook.md`. Plan: `plans/260930-2015-discord-new-user-notification/` (status: completed).

AgentWiki publish skipped — file local là nguồn truth.

---
Status: DONE_WITH_CONCERNS
Summary: Ship v0.0.60 chính thức (develop → main) đóng issue #262 — Discord notification cho user Clerk mới qua POST /clerk-webhook verify Svix fail-closed; 2 lỗi critical (timestamp ms nhân 1000, lộ token qua err.message) sửa trước khi land, 1539/1539 test pass.
Concerns/Blockers: operator phải set env, recreate container và đăng ký webhook trong Clerk Dashboard; không dedupe svix-id, PII sang Discord cần xác nhận quyền xem kênh.
