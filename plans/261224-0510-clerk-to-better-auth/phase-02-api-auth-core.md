---
phase: 2
title: "Lõi auth trong API"
status: done
depends_on: [1]
---

# Pha 2 — Lõi auth trong API

## Mục tiêu

`apps/api-worker` tự phát hành và kiểm tra phiên bằng Better Auth. Có đăng ký, đăng nhập, Google, quên mật khẩu, xác minh email (tắt được), rate limit, thông báo Discord. Mọi route bảo vệ dùng middleware mới.

## Luồng dữ liệu

```text
Request có Bearer ─► corsMiddleware ─► createAuthMiddleware
   ├─ test: deps.verifyAuthToken(token) → { sub }
   └─ thật: createAuth(env).api.getSession({ headers: chỉ Authorization })
         ├─ có user  → c.userId = user.id
         ├─ null     → 401 "Invalid token"
         └─ D1 lỗi   → 500, KHÔNG phải 401

Đăng ký ─► auth_users ─► hook after ─► EVENTS_QUEUE discord.welcome (nuốt lỗi)
        └► auth_accounts ─► auth_sessions ─► header set-auth-token

Quên mật khẩu ─► auth_verifications (băm) ─► EVENTS_QUEUE auth.email ─► Resend
```

## File Ownership

**Tạo** (trong `apps/api-worker/`)
- `src/auth/create-auth.ts` — cấu hình Better Auth theo request
- `src/auth/auth-env.ts` — đọc và kiểm tra biến môi trường, fail-closed
- `src/auth/auth-user-hooks.ts` — kiểm tra tên/ảnh, thông báo người dùng mới
- `src/auth/auth-account-hooks.ts` — xoá mật khẩu và phiên cũ trước khi liên kết Google, không lưu token Google
- `src/auth/auth-rate-limit-store.ts` — bộ đếm cửa sổ cố định trong D1
- `src/routes/auth/auth-routes.ts` — `/api/auth/*`, `/auth/google/start`, `/auth/google/finish`
- `src/middleware/auth.ts` — `extractBearerToken`, `verifyBearerToken`, `createAuthMiddleware`
- `src/services/new-user-message.ts` — nội dung Discord, lấy lại `sanitizeNewUserField` từ lịch sử git của `clerk-webhook.ts`
- `src/queues/auth-email-handler.ts`
- `packages/domain/src/shared/auth-email-templates.ts`
- `test/auth-integration.test.ts`, `test/auth-google-bridge.test.ts`, `test/auth-email-queue.test.ts`, `test/auth-account-takeover.test.ts`, `test/auth-rate-limit.test.ts`

**Sửa**
- `src/index.ts`, `src/env.ts` (thêm biến mới, bỏ `CLERK_AUTHORIZED_PARTIES` ở dòng 23; `CLERK_SECRET_KEY` ở lại tới pha 3), `src/types.ts` (`ClerkTokenVerifier` → `AuthTokenVerifier`, `verifyClerkToken` → `verifyAuthToken`)
- `src/middleware/cors.ts` (13–16), `src/middleware/optional-auth.ts`, `src/middleware/admin-auth.ts` (chỉ chú thích)
- `src/queues/queue-types.ts`, `src/queues/events-consumer.ts`
- 16 file route chỉ đổi import và tên hàm: `routes/uploads/presign.ts`; `routes/admin/{admin-core,admin-learning-content,admin-writing-questions}.ts`; `routes/payment/{orders,subscription}.ts`; `routes/grading/{grading-jobs,grading-submit}.ts`; `routes/user/{onboarding,feedback,tracking,quota,submissions,shared-submissions,telemetry,user-settings}.ts`
- `packages/domain/src/shared/index.ts` (export template)
- `.dev.vars.example`
- `test/cors.test.ts` và 20 file test có `verifyClerkToken`: `admin-questions`, `admin-rbac-and-core`, `admin-round2-hardening`, `admin-users-500-ids`, `grading-compensation-atomic`, `grading-edge-cases`, `grading-file-extraction`, `grading-modes`, `grading-quota-and-p2`, `grading-rewrite`, `grading-workflow`, `internal-api-routes`, `leaderboard-sql`, `local-dev-r2`, `middleware`, `p2-hardening-fixes`, `r2-presign`, `remove-watermark-hardening`, `remove-watermark` (`.test.ts`) và `user-test-helpers.ts`

**Xoá:** `src/middleware/clerk-auth.ts`

## Các bước

### 1. `auth-env.ts`
- `BETTER_AUTH_SECRET` thiếu hoặc < 32 ký tự → ném lỗi rõ ràng, ghi log **tên biến**, không ghi giá trị. Phải tự kiểm tra: thư viện có secret mặc định và chỉ từ chối nó khi nhận ra môi trường production.
- `baseURL` = `BETTER_AUTH_URL`; thiếu thì chỉ chấp nhận origin của request khi hostname là loopback (`isLoopbackHostname`).
- `trustedOrigins` = `resolveAllowedOrigins(env, reqUrl)`. Origin web để chuyển hướng = `WEB_APP_ORIGIN`, thiếu thì phần tử đầu của danh sách.

### 2. `create-auth.ts`

Khung cấu hình; các lựa chọn dưới đây đã chạy trong bản thử, trừ giá trị rate limit:

```ts
betterAuth({
  baseURL, basePath: '/api/auth', secret, trustedOrigins,
  database: drizzleAdapter(createD1Client(env.DB, 'first-primary'), { provider: 'sqlite', schema: authSchema }),
  user: { modelName: 'authUsers' },
  session: { modelName: 'authSessions' },                       // 7 ngày, gia hạn mỗi ngày (mặc định)
  account: { modelName: 'authAccounts', updateAccountOnSignIn: false },   // không lưu token Google
  verification: { modelName: 'authVerifications', storeIdentifier: 'hashed' },
  disabledPaths: ['/change-password', '/link-social', '/unlink-account',
    ...(requireEmailVerification ? [] : ['/send-verification-email', '/verify-email'])],
  emailAndPassword: {
    enabled: true, minPasswordLength: 8, requireEmailVerification,
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }) => { /* UPDATE auth_users SET email_verified = 1; lỗi thì ghi log, không ném */ },
    sendResetPassword: async ({ user, url }) => { /* EVENTS_QUEUE auth.email kind=reset */ },
  },
  emailVerification: { sendOnSignUp: requireEmailVerification,
    ...(requireEmailVerification && { sendVerificationEmail }) },          // cờ tắt: không cấu hình
  onAPIError: { errorURL: `${webOrigin}/sso-callback` },
  socialProviders: googleConfigured ? { google: { clientId, clientSecret } } : {},
  rateLimit: { enabled: true, customStorage: createRateLimitStore(db), customRules },
  advanced: { database: { generateId: 'uuid' }, ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
  databaseHooks: { user, account },
  plugins: [
    bearer({ requireSignature: true }),
    oneTimeToken({ storeToken: 'hashed', expiresIn: 1, disableClientRequest: true }),
    ...(turnstileSecret ? [captcha({ provider: 'cloudflare-turnstile', secretKey: turnstileSecret,
        endpoints: ['/sign-up/email', '/request-password-reset'] })] : []),
  ],
})
```

- Import từ `better-auth/minimal`. **Không** thêm `account.accountLinking.trustedProviders`, **không** đổi `requireLocalEmailVerified`.
- Rate limit khởi điểm (tôi chọn, cần theo dõi): đăng nhập 60/5 phút, đăng ký 60/giờ, quên mật khẩu 5/5 phút, `/sign-in/social` 60/5 phút, `/one-time-token/verify` 60/5 phút, `/get-session: false`. Đăng nhập và đăng ký để cao vì cả lớp 30–40 người có thể chung một IP và vào cùng lúc; đổi lại, một IP thử được khoảng 17.000 mật khẩu/ngày. Quên mật khẩu để thấp vì mỗi lần tốn một email.
- Cửa sổ **cố định**, tính từ yêu cầu đầu tiên và về 0 đúng lúc hết cửa sổ; yêu cầu bị chặn không ghi gì và không kéo dài thời gian chờ. Đừng quay lại `storage: 'database'`: thư viện dời cửa sổ sau mỗi yêu cầu được nhận, nên bộ đếm chỉ về 0 khi IP nghỉ trọn một cửa sổ. Dòng đã hết hạn được dọn khi có cửa sổ mới bắt đầu.
- `auth-routes.ts` chỉ chuyển method + path trong danh sách vào Better Auth, so trên đường dẫn thô (Hono giải mã `%65mail`, khoá rate limit thì không). Thêm endpoint mới phải thêm vào danh sách này.

### 2b. Hook tài khoản
- `account.create.before`: provider khác `credential` thì một `db.batch` xoá dòng `credential` và mọi phiên của user; lỗi phải ném ra để việc liên kết thất bại. Lý do đầy đủ ở mục (e) của [plan.md](plan.md). Đặt mọi token Google thành `null`.

### 3. Hook người dùng
- `create.before`: cắt khoảng trắng; tên rỗng hoặc > 100 ký tự → `APIError('BAD_REQUEST', { code: 'INVALID_NAME' })`. Ảnh chỉ giữ khi khớp `https://*.googleusercontent.com/`, còn lại `null`. Google có thể trả tên rỗng: khi đó dùng "Learner", không dùng phần trước `@` của email vì tên hiện công khai.
- `update.before`: cùng luật tên khi `name !== undefined`; `image !== undefined` → `IMAGE_NOT_ALLOWED`. **Dùng `!== undefined`, đừng dùng `'image' in data`**: khoá luôn tồn tại, bản thử đầu của tôi chặn nhầm cả việc đổi tên.
- `create.after`: gửi `discord.welcome` trong `try/catch`, không bao giờ ném lỗi. Dòng "Clerk ID" thành "User ID".

### 4. Route Google
- `start`: nonce phải khớp `^[A-Za-z0-9_-]{22,64}$`. Tạo Request nội bộ `POST /api/auth/sign-in/social` và gọi `auth.handler`, **không** gọi `auth.api.signInSocial`: chỉ handler mới tính rate limit. Chuyển tiếp `cf-connecting-ip`, đặt `Origin` là origin web. Chép `Set-Cookie` sang phản hồi 302. 429 thì chuyển về `/sso-callback?error=rate_limited`.
- `finish`: `generateOneTimeToken` từ cookie phiên, chuyển về `${webOrigin}/sso-callback#ott=…&nonce=…`. Header `Cache-Control: no-store`, `Referrer-Policy: no-referrer`. Hết hạn cookie phiên bằng đúng tên và thuộc tính lấy từ `(await auth.$context).authCookies.sessionToken` (tên có tiền tố `__Secure-` trên HTTPS). Chỉ xoá cookie, **không** gọi sign-out vì sẽ giết luôn phiên vừa trao cho web.
- Không có phiên → `/sso-callback?error=no_session`.

### 5. Middleware và CORS
- `verifyBearerToken` tạo `Headers` mới chỉ chứa `Authorization`; cookie không bao giờ tới Better Auth từ route ứng dụng.
- Chỉ phiên `null` mới thành 401. Lỗi khác ném ra để thành 500. Middleware cũ biến mọi lỗi thành 401 (`clerk-auth.ts:59`); giữ như vậy thì một trục trặc D1 sẽ đăng xuất người dùng.
- `optional-auth` vẫn bỏ qua lỗi và tiếp tục ẩn danh, nhưng ghi log lỗi không phải 401.
- `EXPOSE_HEADERS` thêm `set-auth-token` (middleware này ghi đè header của plugin, dòng `headers.set('Access-Control-Expose-Headers', …)`). `ALLOW_HEADERS` thêm `x-captcha-response`.

### 6. Email qua queue
- Kiểu mới `auth.email`: `{ type, kind: 'reset' | 'verify', to, url, expiresAt, sendKey }`. Dùng queue để có thử lại và để thời gian phản hồi không phụ thuộc Resend. Đánh đổi: link nằm trong queue/DLQ tối đa 1 giờ còn hiệu lực; ai đọc được queue cũng đã đọc được D1.
- Bỏ qua tin đã quá `expiresAt`. `sendKey` = băm SHA-256 của link, làm Idempotency-Key.
- Không ghi `url` hay `to` ra log. Ngoại lệ: `LOCAL_DEV_MODE=true` và chưa có khoá Resend thì in link ra console để thử cục bộ.
- Template tiếng Việt, chào "bạn": tên do người đăng ký tự đặt và email có thể tới người khác. Email xác minh ghi rõ "nếu bạn không đăng ký, đừng bấm liên kết này".

### 7. Thay thế cơ học
`createClerkAuthMiddleware` → `createAuthMiddleware`; `verifyClerkToken` → `verifyAuthToken`, giữ kiểu trả về `{ sub }`.

## Tiêu chí nghiệm thu và ma trận test

`auth-integration.test.ts` dùng Better Auth thật:

| # | Kịch bản | Kỳ vọng |
| --- | --- | --- |
| 1 | Đăng ký → gọi `/user/settings` bằng token | 200, đúng user |
| 2 | Token sai, token gốc không chữ ký, chỉ có cookie | 401 cả ba |
| 3 | D1 lỗi khi đọc phiên | 500, không phải 401 |
| 4 | Email trùng, khác chữ hoa | 422 |
| 5 | Queue lỗi khi gửi Discord | Đăng ký vẫn 200 |
| 6 | Quên mật khẩu: email có và không có | Cùng mã và cùng thân phản hồi; chỉ email có thật vào queue |
| 7 | Đặt lại mật khẩu | Phiên cũ 401, `email_verified = 1`, dùng lại link → `INVALID_TOKEN` |
| 8 | Có `auth_users` nhưng thiếu `auth_accounts` | Đặt lại mật khẩu xong đăng nhập được |
| 9 | Đăng ký kèm `image: "javascript:…"` | `image` là `null` |
| 10 | Đổi tên | 200; đổi `image` → 400 |
| 11 | Origin lạ | 403 |
| 12 | Vượt giới hạn đăng nhập từ một IP | 429; IP khác vẫn được |
| 13 | `AUTH_REQUIRE_EMAIL_VERIFICATION=true` | `token: null`; đăng nhập 403 cho tới khi mở link; email trùng trả 200 |
| 14 | Thiếu `BETTER_AUTH_SECRET` | 5xx, không rơi về secret mặc định |
| 15 | Có `TURNSTILE_SECRET_KEY`, thiếu header | 400; đăng nhập không bị chặn |
| 16 | `/api/auth/change-password` và mọi method/path ngoài danh sách | 404, không chạm D1 |
| 17 | D1 lỗi khi đánh dấu email đã xác minh sau đặt lại mật khẩu | 200, mật khẩu mới dùng được, có log |

`auth-account-takeover.test.ts` (cờ xác minh tắt và bật): kẻ xấu đăng ký trước, nạn nhân vào bằng Google → mật khẩu và phiên cũ đều bị từ chối; bước xoá lỗi → không liên kết; đặt lại mật khẩu sau đó tạo được mật khẩu mới.

`auth-rate-limit.test.ts`: lưu lượng đều dưới ngưỡng không bao giờ bị chặn; về 0 đúng lúc hết cửa sổ; 80 yêu cầu đồng thời lọt đúng 60; dọn dòng cũ; link đặt lại dùng chung một khoá.

`auth-google-bridge.test.ts` (giả lập token endpoint của Google): thành công trọn vòng; thiếu cookie state; nonce sai định dạng → 400; mã dùng lần hai → 400; email đã có tài khoản mật khẩu chưa xác minh → `account_not_linked`; cùng tình huống sau khi đặt lại mật khẩu → gộp được và chỉ còn Google; không lưu token Google ở cả lần đầu lẫn lần sau; sau `finish` có `Set-Cookie` làm hết hạn phiên trong khi token vẫn sống.

`cors.test.ts`: phản hồi `/api/auth/*` có `set-auth-token` trong `Access-Control-Expose-Headers`.

- [x] Tất cả kịch bản trên PASS, các test cũ không đỏ.
- [x] `git grep -n "clerk-auth\|verifyClerkToken" -- apps/api-worker` không còn kết quả.

## Lệnh kiểm tra

```bash
pnpm --filter @writebuddy/domain test
pnpm --filter @writebuddy/api-worker typecheck
pnpm --filter @writebuddy/api-worker exec vitest run test/auth-integration.test.ts test/auth-google-bridge.test.ts test/auth-email-queue.test.ts
pnpm --filter @writebuddy/api-worker test
pnpm --filter @writebuddy/api-worker build     # wrangler --dry-run, ghi kích thước gzip
```

## Failure modes

| Tình huống | Khả năng × tác động | Phòng/kiểm chứng |
| --- | --- | --- |
| CPU vượt giới hạn gói Free | vừa × cao | Không thấy được ở local; pha 6 đo trên Staging |
| Hook Discord ném lỗi → đăng ký 500 nhưng tài khoản đã tạo | thấp × cao | Test 5 |
| Rate limit gộp mọi người vào một khoá khi thiếu `cf-connecting-ip` | thấp × cao | Test 12; pha 6 kiểm tra khoá thật trong D1 |
| Cả lớp chung IP bị 429 | vừa × vừa | Cửa sổ cố định và ngưỡng 60 ở trên; theo dõi rồi chỉnh |
| Queue chậm: người dùng chờ tối đa ~5 giây (`max_batch_timeout`) | cao × thấp | Chấp nhận |
| `auth_verifications`, `auth_rate_limits` phình dần (dự án quy định 0 Cron) | thấp × thấp | Dòng hết hạn được xoá trong lúc phục vụ yêu cầu, có index theo thời hạn |

## Rollback

Revert commit của pha. Pha 1 vẫn dùng được với Clerk.
