---
title: "Chuyển auth từ Clerk sang Better Auth"
description: "Thay Clerk bằng Better Auth 1.7.31 trong apps/api-worker (Hono + D1) và apps/web; bearer token, Google, quên mật khẩu, trang admin, thông báo Discord."
status: in-progress
priority: P1
branch: feat/better-auth
base: b0d195f
created: 2026-12-24
phases: 6
---

# Chuyển auth từ Clerk sang Better Auth

## Tóm tắt

- Better Auth chạy **bên trong** `apps/api-worker`, dữ liệu nằm trong D1 hiện có, năm bảng `auth_*`. Không có dịch vụ ngoài nào thay Clerk, trừ Google OAuth và Resend.
- Web giữ cơ chế hiện tại: mọi lời gọi API mang `Authorization: Bearer <token>`. Chỉ đổi nơi lấy token.
- `apps/api` (NestJS trên VPS) vẫn dùng Clerk và **không bị sửa**. Vì vậy web mới không chạy được với API cũ: xem mục (g) trước khi merge `develop` → `main`.
- Sáu pha, chạy **tuần tự**. Pha 1–5 không cần gì từ chủ dự án. Pha 6 (Staging) cần.

Ký hiệu nguồn: **[SPIKE]** = tôi chạy thử ngoài repo ngày 2026-12-24 với better-auth 1.7.31, workerd cục bộ và D1 cục bộ; **[DOCS]** = tài liệu chính thức; **[CODE]** = đọc repo tại `b0d195f`; **[UNVERIFIED]** = chưa kiểm chứng được.

## Các pha

| Pha | File | Nội dung | Phụ thuộc | Rủi ro (khả năng × tác động) | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| 1 | [phase-01-d1-schema-and-dependencies.md](phase-01-d1-schema-and-dependencies.md) | Migration D1, đổi `clerk_id`, bỏ webhook Clerk, thêm gói | không | thấp × cao | done |
| 2 | [phase-02-api-auth-core.md](phase-02-api-auth-core.md) | Better Auth trong Worker, middleware, Google, email, Discord, rate limit | 1 | vừa × cao | done |
| 3 | [phase-03-api-user-data-and-clerk-removal.md](phase-03-api-user-data-and-clerk-removal.md) | Admin users, tra email, bình luận công khai, avatar; gỡ `@clerk/backend` | 2 | vừa × vừa | done |
| 4 | [phase-04-web-auth.md](phase-04-web-auth.md) | Thay toàn bộ Clerk trong web, thêm quên/đặt lại mật khẩu | 2, 3 (chỉ hợp đồng API bên dưới) | vừa × cao | completed |
| 5 | [phase-05-release-guard-e2e-docs.md](phase-05-release-guard-e2e-docs.md) | Chốt chặn phát hành, e2e, tài liệu | 4 | thấp × cao | completed |
| 6 | [phase-06-staging-rollout.md](phase-06-staging-rollout.md) | Đưa lên Staging và nghiệm thu | 5 + việc của chủ dự án | vừa × vừa | **in-progress** |

Tính đến 2026-12-24, bản `367d833`: mục bắt buộc 12–16 đã đạt trên Staging. Pha 6 còn mở, xem [kết quả nghiệm thu](phase-06-staging-rollout.md#kết-quả-nghiệm-thu-2026-12-24).

```text
1 ──► 2 ──► 3 ──► 4 ──► 5 ──► 6 (cần chủ dự án)
            └ 4 có thể chạy song song với 3 (khác thư mục), nhưng mặc định tuần tự
```

**Song song:** chỉ cặp 3 và 4 là an toàn về file. Máy có 11 GB RAM và đã từng hết bộ nhớ, nên mặc định vẫn làm tuần tự. Nếu chạy song song thì không chạy hai bộ test nặng cùng lúc.

## Quyền sở hữu file

Mỗi pha chỉ sửa file trong mục "File Ownership" của nó. Một số file bắt buộc phải sửa ở nhiều pha tuần tự; pha sau nhận bàn giao khi pha trước đã xong:

| File | Pha | Mỗi pha sửa gì |
| --- | --- | --- |
| `pnpm-lock.yaml`, `apps/api-worker/package.json` | 1 → 3 | 1 thêm `better-auth`; 3 gỡ `@clerk/backend` |
| `apps/web/package.json` | 1 → 4 → 5 | 1 thêm `better-auth`; 4 gỡ `@clerk/clerk-react`; 5 sửa script `build` |
| `pnpm-lock.yaml` (lần nữa) | 4 | 4 gỡ `@clerk/clerk-react` |
| `apps/api-worker/.dev.vars.example` | 2 → 3 | 2 thêm biến mới; 3 bỏ khối Clerk |
| `apps/api-worker/src/{index,env,types}.ts` | 1 → 2 → 3 | 1 bỏ webhook; 2 thêm auth và đổi bộ xác thực token; 3 bỏ kiểu admin/email/profile của Clerk, mount avatar |
| `apps/api-worker/src/queues/events-consumer.ts` | 2 → 3 | 2 thêm nhánh `auth.email`; 3 đổi tên dep tra email |
| `apps/api-worker/test/leaderboard-sql.test.ts` | 1 → 2 | 1 đổi bảng danh tính; 2 đổi tên dep token |
| `apps/api-worker/test/{user-test-helpers,admin-*,grading-email-queue}.ts` | 2 → 3 | 2 đổi tên dep token; 3 đổi dep email/profile/admin |

Pha 3 và 4 cùng sửa `pnpm-lock.yaml`. Nếu chạy song song, pha 4 gỡ gói **sau** khi pha 3 xong.

## Quyết định kiến trúc

### a. Bearer token, không dùng cookie

**Chọn:** web lưu token phiên có chữ ký trong `localStorage` và gửi bằng header `Authorization`. API chỉ đọc header này; web gọi với `credentials: 'omit'`.

**Lý do**
- Staging đặt web và API ở hai host `*.workers.dev`. `workers.dev` nằm trong Public Suffix List (dòng 12885, bản 2026-12-23), nên hai host này là **khác site**: cookie của API là cookie bên thứ ba, Safari chặn. Localhost 9000↔9001 và production (`writebuddy.io.vn` / `api.writebuddy.io.vn`) thì cùng site, nên lỗi cookie sẽ chỉ hiện trên Staging. Nguồn: https://publicsuffix.org/list/public_suffix_list.dat ; ghi chú Safari: [cookies](https://github.com/better-auth/better-auth/blob/v1.7.31/docs/content/docs/concepts/cookies.mdx).
- Toàn bộ web đã gửi Bearer, kể cả luồng SSE thanh toán, vì SSE đang dùng `fetch` chứ không phải `EventSource` (`apps/web/src/app/api-client.ts:24-29`, `apps/web/src/app/checkout-order-stream.ts`). Không phải sửa SSE.
- API không đọc cookie nên các route ứng dụng không có bề mặt CSRF. Riêng `/api/auth/*`, `trustedOrigins` dùng chung danh sách với CORS (`resolveAllowedOrigins`, `apps/api-worker/src/middleware/cors.ts:31`). [SPIKE] Origin lạ nhận 403 `INVALID_ORIGIN`.

**Cấu hình đã thử** [SPIKE]: `bearer({ requireSignature: true })`; token gốc không chữ ký bị từ chối; token mới trả về qua header `set-auth-token`; client `better-auth/client` với `credentials: 'omit'` đăng ký, đọc phiên, đổi tên, đăng xuất đều chạy. Tài liệu: [bearer](https://github.com/better-auth/better-auth/blob/v1.7.31/docs/content/docs/plugins/bearer.mdx).

**Đánh đổi:** token sống 7 ngày và JavaScript đọc được, trong khi JWT của Clerk rất ngắn. Nếu web có lỗ hổng XSS thì kẻ tấn công lấy được phiên. Bù lại, phiên thu hồi được ngay trong D1. Khi production chạy cùng site, có thể chuyển sang cookie ở một đợt khác.

**Google không dùng popup hay cookie phía web.** Luồng [SPIKE] (đầu token của Google được giả lập):

```text
web: tạo nonce, lưu nonce + returnUrl vào sessionStorage
 └► chuyển trang tới API GET /auth/google/start?nonce=…      (đặt cookie state trên origin API)
     └► accounts.google.com ► API /api/auth/callback/google  (đổi code, tạo phiên)
         └► API /auth/google/finish?nonce=…                  (sinh mã dùng một lần, xoá cookie phiên)
             └► web /sso-callback#ott=…&nonce=…              (so nonce, xoá fragment khỏi URL)
                 └► POST /api/auth/one-time-token/verify ► header set-auth-token
```

Mã dùng một lần sống 1 phút, lưu dạng băm, dùng lại bị từ chối. Nonce chặn kẻ khác đăng nhập nạn nhân vào tài khoản của họ. `returnUrl` không đi qua API nên không có open redirect.

### b. Băm mật khẩu: giữ scrypt mặc định, cần Workers Paid

[SPIKE] Một lần băm hoặc kiểm tra tốn khoảng **120 ms CPU** trên máy này (5 lần: 615,6 ms). Bản build dùng `node:crypto` scrypt gốc của workerd. Gói Free chỉ cho **10 ms CPU mỗi request**, gói Paid mặc định 30 giây ([Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/#cpu-time)).

- **Giả định cần kiểm tra [UNVERIFIED]:** tài khoản Cloudflare đang ở gói Workers Paid. Nếu là Free, đăng nhập bằng mật khẩu có thể lỗi 1102. Tài liệu Cloudflare lưu ý: version deploy khi còn ở Free không tự nhận giới hạn mới, phải deploy lại sau khi nâng gói.
- Không hạ độ mạnh thuật toán để vừa gói Free.

### c. Schema và adapter

- Năm bảng `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications`, `auth_rate_limits`. Bảng cuối do bộ đếm của ta dùng (`key`, `count`, `reset_at`), không theo mẫu của thư viện. `auth_accounts` có unique `(provider_id, account_id)`. Không đụng bảng `users` đang giữ gói cước.
- ID người dùng của Better Auth (UUID) là `user_id` ở mọi bảng, đúng vai trò của Clerk ID trước đây.
- `users.clerk_id` **đổi tên** thành `users.auth_user_id`. SQLite đổi tên cột tại chỗ, dữ liệu giữ nguyên. [SPIKE] đã áp `0000` rồi `0001` lên D1 có sẵn dữ liệu: hàng cũ còn nguyên, `ON CONFLICT(auth_user_id)` chạy, rollback rồi áp lại vẫn giữ dữ liệu, bộ lint migration của repo PASS.
- Thời gian: Better Auth ghi `2026-12-24T05:16:11.326Z`, đúng 24 ký tự, qua được CHECK `utc24`. [SPIKE]
- Adapter Drizzle trên D1 **không có transaction** ([database](https://github.com/better-auth/better-auth/blob/v1.7.31/docs/content/docs/concepts/database.mdx)). Hậu quả và cách xử lý ở mục (d).
- Tạo `auth` cho từng request vì binding chỉ có trong request: khoảng 0,6 ms mỗi lần [SPIKE]. Luôn dùng phiên D1 `first-primary` riêng, vì một số route đang đọc ở chế độ khác (`apps/api-worker/src/middleware/d1-mode.ts:34`).
- Kích thước Worker thử (Better Auth + Hono + Drizzle): 283 KiB gzip.

### d. Đăng ký không để dữ liệu dở dang

**Chọn:** bớt việc phải ghi, thay vì cố ghi nhiều bảng cho đúng.

- **Không tạo hàng `users` khi đăng ký.** Code hiện tại đã coi thiếu hàng là gói miễn phí (`lazy-subscription.ts:68`, `admin-users-plans-sql.ts:38`), và kích hoạt thanh toán tự upsert (`payment-activation.ts:47-51`). [CODE]
- **Bỏ bảng `leaderboard_user_identities`.** Bảng xếp hạng JOIN thẳng `auth_users`. Hai lợi ích: không có bản sao để lệch, và đổi tên/ảnh có hiệu lực ở bảng xếp hạng (trước đây webhook chỉ xử lý `user.created`, `clerk-webhook.ts:71`).
- **Discord** gửi qua `EVENTS_QUEUE` như hiện nay, trong hook `user.create.after`. Hook bắt mọi lỗi và không bao giờ ném ra; mất thông báo không làm hỏng đăng ký.

Còn lại một lỗi có thật [SPIKE]: nếu Worker chết giữa lúc ghi `auth_users` và `auth_accounts`, email bị giữ chỗ mà chưa có mật khẩu, đăng ký lại báo "email đã tồn tại". **Đặt lại mật khẩu tự chữa được** vì nó tạo tài khoản mật khẩu còn thiếu. Do đó thông báo "email đã tồn tại" trên web phải kèm lối tới "Quên mật khẩu".

### e. Bảo mật

| Nguy cơ | Xử lý | Bằng chứng |
| --- | --- | --- |
| Kẻ xấu đăng ký trước email của nạn nhân, nạn nhân vào bằng Google rồi bị gộp chung tài khoản | Giữ mặc định từ chối gộp khi email cục bộ chưa xác minh; **không** đưa Google vào `trustedProviders`. Web hướng dẫn đặt lại mật khẩu. Đặt lại thành công thì đánh dấu email đã xác minh (link chứng minh người đó đọc được hộp thư), thu hồi mọi phiên cũ, và sau đó Google gộp được. **Chừng đó chưa đủ:** nếu email được xác minh theo đường khác, mật khẩu của kẻ xấu vẫn sống sau khi gộp. Xem "Liên kết Google lần đầu" bên dưới | [SPIKE] `account_not_linked`; [users-accounts](https://github.com/better-auth/better-auth/blob/v1.7.31/docs/content/docs/concepts/users-accounts.mdx) |
| Dò mật khẩu | Bộ đếm cửa sổ cố định trong D1, khoá theo `cf-connecting-ip` + đường dẫn, tăng bằng một câu UPSERT qua `rateLimit.customStorage`. **Không dùng `storage: 'database'`** của thư viện: nó dời cửa sổ sau mỗi yêu cầu được nhận, nên một IP dùng chung không bao giờ nghỉ sẽ bị chặn dù lưu lượng thấp. Bộ nhớ trong không dùng được vì mỗi isolate đếm riêng. Rate limit binding của Cloudflare chỉ gần đúng và tính theo từng vùng, chu kỳ 10/60 giây | `auth-rate-limit.test.ts`: 80 yêu cầu đồng thời, giới hạn 60 → đúng 60 lọt; bộ đếm về 0 đúng lúc hết cửa sổ; [rate-limit](https://github.com/better-auth/better-auth/blob/v1.7.31/docs/content/docs/concepts/rate-limit.mdx) |
| Lộ email nào đã đăng ký | Đăng nhập sai và quên mật khẩu trả lời giống nhau. **Đăng ký thì vẫn lộ** (422) khi chưa bật xác minh email; bật lên thì hết lộ. Chấp nhận ở giai đoạn này | [SPIKE] |
| Phiên cũ sau khi đổi mật khẩu | `revokeSessionsOnPasswordReset: true`. Tắt `/change-password` vì web không có màn hình này và client có thể bỏ qua việc thu hồi phiên | [SPIKE] phiên cũ chết; endpoint đã tắt trả 404 |
| Bot đăng ký hàng loạt (Clerk từng có CAPTCHA) | Giới hạn theo IP ngay; Cloudflare Turnstile bật bằng biến môi trường. **Nên bật trước production** vì mỗi tài khoản rác có lượt chấm AI miễn phí | [SPIKE] thiếu mã → 400 `MISSING_RESPONSE`; chưa thử với Turnstile thật |
| Ảnh đại diện là URL tuỳ ý | [SPIKE] Better Auth nhận cả `javascript:`. Chặn sửa `image` qua `/update-user`, chỉ cho đổi qua endpoint tải ảnh của ta; lúc tạo chỉ giữ ảnh từ `*.googleusercontent.com` | [SPIKE] |
| Token Google trong D1 | Không lưu access/refresh/id token, vì app không gọi API Google: hook `account.create.before` đặt `null`, `updateAccountOnSignIn: false` chặn ghi lại ở lần đăng nhập sau | `auth-google-bridge.test.ts` |
| Người chưa đăng nhập ghi D1 không giới hạn (thư viện đếm cả đường dẫn không tồn tại) | Chỉ chuyển method + path đang dùng vào Better Auth, so trên đường dẫn thô; còn lại 404 trước khi chạm D1. Mọi `/reset-password/<token>` của một IP dùng chung một khoá | `auth-rate-limit.test.ts` |
| Tên do người đăng ký tự đặt nằm trong email gửi tới người khác | Email đặt lại/xác minh không chèn tên | `auth-integration.test.ts` |

**Liên kết Google lần đầu xoá mật khẩu và phiên cũ.** Kẻ xấu đăng ký bằng email nạn nhân; email đó được xác minh; nạn nhân vào bằng Google. Nếu chỉ gộp, mật khẩu và phiên của kẻ xấu vẫn dùng được. Vì vậy:
- Hook `account.create.before` xoá dòng `credential` và mọi phiên của user **trước khi** dòng Google được ghi. Xoá lỗi thì việc liên kết thất bại. **Đừng chuyển sang `after`**: lúc đó dòng Google đã có, lần đăng nhập sau bỏ qua bước xoá và lỗ hổng còn nguyên.
- Khi không bắt xác minh email: không cấu hình `sendVerificationEmail`, và `/send-verification-email`, `/verify-email` trả 404. Nếu mở, kẻ xấu gọi được mà không cần đăng nhập để nhờ nạn nhân bấm link xác minh hộ.
- Khi bắt xác minh: `/verify-email` mở, `/send-verification-email` vẫn đóng vì web không dùng. Link hết hạn thì đi đường quên mật khẩu, cũng xác minh được email. Email xác minh ghi rõ "nếu bạn không đăng ký, đừng bấm".
- Hệ quả đã chấp nhận: người dùng thật cũng mất mật khẩu cũ ở lần liên kết đầu tiên; đặt lại được qua quên mật khẩu.
- Yêu cầu đăng nhập của kẻ xấu đã qua bước kiểm tra mật khẩu nhưng ghi phiên ngay sau lúc xoá: ban đầu chấp nhận là "không chặn", nhưng review vòng 2 xếp P2 và **bắt buộc vá trước production**. Xem mục 8 trong "Cập nhật của Chief".

**Hệ quả của việc không xác minh email:** ai cũng có thể đăng ký bằng địa chỉ của người khác, và báo cáo chấm bài (tối đa 10 email/ngày, `grading-email-service.ts:16`) sẽ gửi tới người đó. Kế hoạch giữ đúng quyết định của chủ dự án. Nên bật `AUTH_REQUIRE_EMAIL_VERIFICATION=true` trước production; chỉ cần đổi biến, không cần sửa code.

### f. Admin

Giữ danh sách ID trong `ADMIN_USER_IDS` / `CONTENT_EDITOR_USER_IDS`, rỗng thì không ai là admin (`apps/api-worker/src/middleware/admin-auth.ts:15`). Không thêm cột quyền, không cấp quyền theo email.

**Cấp admin đầu tiên:** chủ dự án đăng nhập (nên bằng Google) → mở trang Hồ sơ → bấm sao chép "Mã tài khoản" → người vận hành đặt mã đó vào `ADMIN_USER_IDS`.

**Cấm** tra ID theo email trong D1 hay lấy từ tin Discord: khi email chưa xác minh, hàng mang email đó có thể do người khác tạo. Mã phải lấy từ chính phiên đang đăng nhập.

### g. Thứ tự phát hành

**Có, web production sẽ hỏng đăng nhập** nếu web build từ `main` sau khi merge mà API vẫn là VPS: VPS chỉ nhận token Clerk. Ngày 2026-12-24, `https://api.writebuddy.io.vn/api/auth/ok` trả 404, tức API production chưa có Better Auth.

- `main` tự deploy **API VPS** (`.github/workflows/deploy-api.yml`); phần này không hỏng vì `apps/api` không đổi.
- Web không có workflow deploy; `deploy:web` là lệnh tay (`package.json:34`). Cloudflare có tự build web từ `main` hay không: **[UNVERIFIED]**, chỉ xem được trong dashboard.
- `main` hiện **không được bảo vệ** trên GitHub.
- Cổng 2 của runbook (`docs/cloudflare-migration-maintenance-runbook.md`, mục 5.1) đang yêu cầu deploy web từ `develop` **trước** khi chuyển API. Sau thay đổi này, làm theo đó sẽ khoá người dùng ở ngoài.

**Ba lớp chặn (pha 5):**
1. **Quy tắc:** không merge `develop` → `main` cho tới giờ cutover. Đây là lớp chính.
2. **Chốt tự động:** build web cho production dừng nếu API đích không trả `{"ok":true}` tại `/api/auth/ok`. Áp dụng cho `pnpm deploy:web` và bản build trên Cloudflare của nhánh `main`.
3. **Runbook:** chuyển API trước, deploy web ngay sau, cùng một cửa sổ bảo trì. Đánh dấu commit web Clerk cuối để rollback cả đôi.

### h. Test

- Bộ test api-worker tiếp tục dùng bảng token giả → user. Dep `verifyClerkToken` đổi tên thành `verifyAuthToken`, giữ nguyên kiểu trả về `{ sub }`, nên 20 file test chỉ cần đổi tên.
- Thêm bộ test tích hợp dùng **Better Auth thật** trên D1 thật trong workerd. [SPIKE] đã chạy được với `@cloudflare/vitest-plugin` và vitest 4.1.12, đúng phiên bản của repo.
- E2E cục bộ: giả lập `/api/auth/get-session` thay cho `**/v1/client**`.
- E2E Staging: một tài khoản test riêng, script đăng nhập qua API rồi ghi token vào `storageState`. Không cần mở trình duyệt hay vượt Google.

## Hợp đồng API (đóng băng cho pha 2–4)

Gốc: `VITE_API_URL`. Lỗi của Better Auth có dạng `{ code, message }`; web dịch theo `code`.

| Method + path | Body | Thành công | Lỗi cần xử lý |
| --- | --- | --- | --- |
| POST `/api/auth/sign-up/email` | `{ email, password, name }` | 200 `{ token, user }`, header `set-auth-token`; **`token: null`** nếu bật xác minh email | 422 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`, 400 `PASSWORD_TOO_SHORT`, `INVALID_NAME`, `MISSING_RESPONSE` |
| POST `/api/auth/sign-in/email` | `{ email, password }` | 200 + `set-auth-token` | 401 `INVALID_EMAIL_OR_PASSWORD`, 403 `EMAIL_NOT_VERIFIED`, 429 |
| POST `/api/auth/sign-out` | `{}` (thân rỗng → 400) | 200 | |
| GET `/api/auth/get-session` | | `{ session, user }` hoặc `null` | 5xx: **không** coi là đã đăng xuất |
| POST `/api/auth/update-user` | `{ name }` | 200 | 400 `INVALID_NAME`, `IMAGE_NOT_ALLOWED` |
| POST `/api/auth/request-password-reset` | `{ email, redirectTo }` | 200, giống nhau cho mọi email | 403 nếu `redirectTo` lạ, 429 |
| POST `/api/auth/reset-password` | `{ token, newPassword }` | 200 | 400 `INVALID_TOKEN` |
| GET `/auth/google/start?nonce=` | | 302 tới Google | 400 nonce sai, 503 khi chưa cấu hình Google; vượt giới hạn hoặc lỗi khởi tạo → 302 về web `/sso-callback?error=rate_limited` hoặc `?error=internal_server_error` |
| POST `/api/auth/one-time-token/verify` | `{ token }` | 200 + `set-auth-token` | 400 |
| POST `/user/avatar` | multipart `file` | 200 `{ imageUrl }` | 400, 404 khi không có trong `auth_users`, 413, 503 |
| GET `/api/auth/ok` | | 200 `{"ok":true}` | |

Khi Turnstile bật, web gửi mã trong header `x-captcha-response` ở đăng ký và quên mật khẩu.

## Biến môi trường mới (chỉ tên, không ghi giá trị vào repo)

| Tên | Loại | Bắt buộc | Ghi chú |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | secret | có | ≥ 32 ký tự ngẫu nhiên. Thiếu thì API từ chối mọi yêu cầu auth |
| `BETTER_AUTH_URL` | var | có (trừ localhost) | Origin công khai của API |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | var / secret | không | Thiếu thì nút Google báo chưa khả dụng |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | var | không | Mặc định `false` |
| `TURNSTILE_SECRET_KEY` | secret | không | Có thì bật CAPTCHA |
| `VITE_TURNSTILE_SITE_KEY` | build web | không | Phải bật/tắt cùng cặp với khoá trên |
| `VITE_GOOGLE_SIGN_IN_ENABLED` | build web | không | `true` mới hiện nút Google; bật khi API đã có `GOOGLE_*` |
| `WEB_AUTH_GUARD_API_URL` | lúc chạy chốt | chỉ khi đang bảo trì | Origin riêng của API Worker; bị bỏ qua khi API không trả trang bảo trì |

Bỏ: `CLERK_SECRET_KEY`, `CLERK_AUTHORIZED_PARTIES`, `CLERK_WEBHOOK_SECRET`, `VITE_CLERK_PUBLISHABLE_KEY`.

## Khác với hiện trạng, cần biết trước

- **Một ô "Họ tên"** thay cho hai ô Họ/Tên. Better Auth chỉ có trường `name`; tách "Trần Hữu Vinh" thành họ và tên không thể làm đúng chắc chắn.
- Mã OTP 6 số khi đăng ký biến mất; nếu bật xác minh, người dùng nhận **link**.
- Dữ liệu thử trên Staging gắn với Clerk ID cũ (bài nộp, tiến độ) thành mồ côi. Chấp nhận theo quyết định clean-slate.

## Phiên bản

Ghim `better-auth` **1.7.31** (2026-12-18). Bản 1.7.32 ra ngày 2026-12-23, chưa đủ một ngày tuổi và không có bản vá bảo mật liên quan. Các cảnh báo bảo mật công khai trên GitHub ảnh hưởng bản trước 1.7.16.

## Việc chỉ chủ dự án làm được

Không việc nào chặn code (pha 1–5).

| Việc | Chặn |
| --- | --- |
| Xác nhận tài khoản Cloudflare ở gói Workers Paid | Staging: đăng nhập bằng mật khẩu |
| Tạo Google OAuth client, redirect URI `<API>/api/auth/callback/google` cho Staging, production và `http://localhost:9001` | Staging: chỉ phần Google |
| Khoá Resend và xác minh tên miền gửi; chốt `writebuddy.io.vn` hay `writebuddy.vn` (code đang lệch nhau) | Staging: chỉ phần quên mật khẩu |
| Xem Cloudflare có tự build web production từ `main` không; bật bảo vệ nhánh `main` | Merge vào `main` |
| Tạo Turnstile (site key + secret) | Chỉ production |

## Câu hỏi còn mở

1. Gói Cloudflare: Free hay Paid? Mặc định kế hoạch: Paid.
2. Web production có tự build từ `main`? Mặc định: coi như **có**, nên không merge.
3. Web Staging `writebuddy-staging` được deploy bằng cách nào? Repo không có workflow hay tài liệu. Fullstack Dev hỏi Chief trước pha 6.
4. Bật xác minh email trước production? Đề xuất: có.

## Việc sau merge

**Khoá merge `develop` → `main` vẫn giữ nguyên** tới giờ cutover, xem [mục (g)](#g-thứ-tự-phát-hành).

Trạng thái ghi ngày 2026-12-24. Đường dẫn tính từ `apps/web/src/app/`, trừ khi ghi khác.

### Đã vào `develop`: PR #316 (merge `e9aa06f`)

Bốn góp ý P3 của Code Reviewer tại `367d833` đã sửa xong:

- [x] **P3-C** (`362f38d`): kết quả chấm về sau khi đã huỷ bài không còn đưa bài cũ trở lại ở tab khác.
- [x] **P3-A** (`52cc931`): tín hiệu huỷ đến muộn không còn xoá Full Test của người dùng kế tiếp; tín hiệu nay kèm giờ đăng xuất.
- [x] **P3-B** (`15ae229`): đăng xuất vẫn chạy hết khi trình duyệt chặn `localStorage`.
- [x] **P3-D** (`5d1b85d`, `e2042e2`): có thông báo riêng cho `FAILED_TO_CREATE_USER`; bài viết đơn, gồm `revisionEssayContent`, được xoá ở mọi tab khi đăng xuất.

### Đã vào `develop`: PR #318 (merge `ed922a1`, head `113a617`)

- **Trang trắng khi bấm Back** lúc trang đích đang tải sau đăng nhập (`eaaf627`).
- **Giữ trang đích** qua đăng nhập (`0077e11`), đăng ký và onboarding (`58ba78a`).
- **Kết quả chấm về muộn** không kéo người dùng khỏi bài đang viết mà hiện thông báo có link (`4fc3dc0`). Kết quả Full Test được lưu ngay nếu bài chưa đổi (`3bef280`), và không ghi đè lần chấm lại Task 2 mới hơn (`f675691`). Câu hỏi tự nhập đang soạn được giữ (`cab34fb`).
- **Mã chia sẻ** không còn lọt sang Google Analytics, Facebook Pixel và Sentry (`81102f4`).
- **Đăng xuất ở tab khác** không còn để lại `returnUrl` của người trước ở trang làm bài, Full Test, kết quả Full Test và trang chia sẻ (`7fb9004`).
- **Tab nhận tin đăng xuất muộn**, cùng lúc với phiên đăng nhập mới, không còn bị trắng trang (`b7cb23e`).
- **Sentry** không còn mất lỗi gốc khi trình duyệt thiếu `structuredClone` hoặc dữ liệu lỗi không sao chép được (`0238511`).
- **Địa chỉ chia sẻ viết hoa** (`/SHARED/<mã>`) không còn làm lọt mã sang Google Analytics (`113a617`).

Kiểm thử tại `113a617`:

- Code Reviewer: APPROVE.
- Web 531/531 test, typecheck và build đạt.
- Hai tab trên Chromium, tab đầu bị đóng băng lúc tab kia đăng xuất rồi đăng nhập: đạt 4/4. Đối chứng `7fb9004` trắng trang 4/4. Phản hồi chấm bài là giả lập.
- `/submit/custom` chưa thử trên trình duyệt theo luồng thật, vì giao diện không có đường dẫn tới; chỉ có unit test.
- Bằng chứng (trên máy, ngoài repo): `/data/projects/qa-evidence/better-auth-113a617/REPORT.md`.

### Đánh đổi đã chấp nhận

- **Google Analytics:** sau khi mở địa chỉ có mã chia sẻ, các sự kiện tự động của `gtag.js` tắt tới lần tải trang sau. Lượt xem trang vẫn gửi, với địa chỉ đã bỏ mã.
- **Facebook Pixel** chỉ ghi lượt xem lúc tải trang, không ghi khi chuyển trang trong app, và không ghi gì ở địa chỉ có mã chia sẻ. Cần tính tới điều này nếu bật lại Pixel (`VITE_FB_PIXEL_ID`).
- **Giai đoạn chuyển phiên bản:** tab còn chạy bản web cũ có thể xoá Full Test người sau vừa mở, hoặc giữ bài của người trước.

### Còn lại, chưa sửa

- [ ] Quên mật khẩu, đặt lại mật khẩu và trang lỗi Google về `/sign-in` không kèm `returnUrl` (`components/auth/forgot-password-form.tsx`, `components/auth/reset-password-form.tsx`, `../routes/_auth/sso-callback.tsx`).
- [ ] Mở trang `/admin` khi chưa đăng nhập cũng về `/sign-in` không kèm `returnUrl` (`components/admin-gate.tsx`).
- [ ] Đăng xuất ở tab khác khi bài đang chấm: tab đang chờ còn hỏi trạng thái chấm thêm 1 lần (`grading-job-poller.ts`).
- [ ] **P3:** `auth/use-sign-in-redirect.ts:24`. Mất dấu đăng xuất nếu phiên tải lại xong đúng giữa sự kiện xoá bài và sự kiện xoá token.
- [ ] **P3:** `shared-analytics-hygiene.ts:90` và `../main.tsx:24`. Nếu `beforeSend` ném lỗi, Sentry bỏ sự kiện gốc và gửi một sự kiện mới về lỗi đó mà không qua bước che mã.
- [ ] **P3:** `shared-analytics-hygiene.ts:81-90`. `Date`, `Map` và `URL` thành `{}` ở vài trường gửi Sentry.

### Chưa kiểm chứng

- Google, email, Turnstile và Discord thật.
- Safari.
- Chấm bài AI thật cùng các bản sửa của PR #316 và #318.

## Cập nhật của Chief (2026-12-24, tra Cloudflare chỉ đọc)

Thay cho câu hỏi mở 1–3 ở trên.

1. **Gói Workers: nhiều khả năng là Paid, chưa xác nhận bằng trang thanh toán** (token không có quyền đọc billing). Trong 6 ngày, một Worker khác cùng tài khoản có 12.911 request thành công với CPU trung vị 11,8 ms và P99.9 170 ms, không có trạng thái `exceededCpu` nào. Không chặn pha 6; pha 6 vẫn đo CPU đăng nhập.
2. **Web production coi như tự deploy từ `main`.** Worker production là `write-buddy` (domain `writebuddy.io.vn`), không phải tên `writebuddy` trong `apps/web/wrangler.toml`. Trong 8 lần merge gần nhất, 3/3 lần có đổi `apps/web` được deploy sau 1–3 phút, 5/5 lần không đổi thì không. Không đọc được cấu hình build nên chưa biết đó là tự động hay do người làm.
   - Vì vậy merge `develop` → `main` sau khi nhánh này vào `develop` sẽ làm hỏng đăng nhập production. Chốt theo `WORKERS_CI_BRANCH=main` ở pha 5 là bắt buộc.
   - `pnpm deploy:web` đang nhắm Pages project `writebuddy`, có vẻ không phải nơi phục vụ production. Pha 5 kiểm tra và ghi đúng vào tài liệu; không tự đổi đích deploy.
3. **Web Staging** là Worker `writebuddy-staging`, các lần deploy gần nhất đều có nguồn `wrangler`. Pha 6 build với `VITE_API_URL` của Staging rồi deploy bằng wrangler với `--name writebuddy-staging`; không dùng tên mặc định trong `wrangler.toml`.
4. **Xác minh email:** giữ mặc định tắt trên Staging. Bật hay không trước production do chủ dự án quyết.

5. **Hợp đồng API đã chỉnh theo code thật sau pha 3:** `/auth/google/start` và `/user/avatar`. Đường dẫn cài đặt người dùng thật là `/user-settings`.
6. **Khoá lệnh nặng dùng chung với `feat/ui-redesign`:** mọi lệnh test, build, typecheck, cài gói và e2e chạy qua `flock -w 1800 /data/projects/.writebuddy-heavy.lock <lệnh>`. Không lồng khoá trong khoá.
7. **Phối hợp với `feat/ui-redesign`** (nguồn: `/data/projects/wt-ui-redesign/plans/261224-0525-ui-redesign/plan.md`): merge auth vào `develop` trước, redesign sau. Các file dễ xung đột là `routes/_app.tsx`, `routes/_fullscreen.tsx`, `account-menu.tsx`; ở ba file này chỉ sửa dòng auth, không dọn dẹp hay đổi bố cục.
8. **Review vòng 2: `a3a014f` được APPROVED, kèm một P2 mới.** Một yêu cầu đăng nhập bằng mật khẩu đang chạy dở lúc liên kết Google hoặc đặt lại mật khẩu có thể ghi phiên ngay sau khi các phiên cũ đã bị xoá, nên phiên của kẻ xấu còn sống. **Đã vá ở `29de421`; Code Reviewer APPROVE tại `aaecf03`.** Bản phát hành production phải chứa commit này.
9. **Đích deploy web vẫn chờ chủ dự án chốt** (tính đến `aaecf03`). Production là Worker `write-buddy`; `pnpm deploy:web` nhắm Pages project `writebuddy`; `apps/web/wrangler.toml` ghi Worker `writebuddy`. Chưa rõ hai đích sau còn tồn tại không. Đã ghi vào runbook mục 5.1, không tự đổi.
