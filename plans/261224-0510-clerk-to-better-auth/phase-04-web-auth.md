---
phase: 4
title: "Auth trên web"
status: completed
depends_on: [2, 3]
---

# Pha 4 — Auth trên web

## Mục tiêu

`apps/web` không còn Clerk. Người dùng đăng ký, đăng nhập, dùng Google, quên và đặt lại mật khẩu, sửa tên/ảnh, đăng xuất. Giữ giao diện hiện có. Hợp đồng API ở [plan.md](plan.md#hợp-đồng-api-đóng-băng-cho-pha-24).

## File Ownership (tất cả trong `apps/web/`)

**Tạo**
- `src/app/auth/auth-token-store.ts` — đọc/ghi/xoá token, phát sự kiện, đồng bộ nhiều tab
- `src/app/auth/auth-client.ts` — `createAuthClient` với Bearer
- `src/app/auth/auth-context.tsx` — `AuthProvider`, `useAuth`, `useUser`
- `src/app/auth/google-sign-in.ts` — nonce, `sessionStorage`, chuyển trang, kiểm tra khi quay về
- `src/app/auth/auth-error-message.ts` — `code` → khoá i18n
- `src/app/components/auth/{forgot-password-form,reset-password-form,turnstile-widget}.tsx`
- `src/routes/_auth/{forgot-password,reset-password}.tsx`
- `test/{auth-token-store,auth-google-callback,auth-error-message,auth-session-state}.test.ts`

**Sửa**
- `src/main.tsx`, `src/app/api-client.ts` (23–38, thêm hàm tải avatar), `src/app/query-client.ts` (nếu cần để xoá cache), `src/app/shared-analytics-hygiene.ts`
- `src/app/components/{admin-gate,onboarding-guard,account-menu,custom-profile-form,admin-users-list}.tsx`
- `src/app/components/auth/{custom-sign-in-form,custom-sign-up-form}.tsx`
- `src/app/hooks/use-email-capture.ts`
- `src/routes/{_app,_auth,_fullscreen,admin,onboarding,index,privacy,shared.$shareToken}.tsx`, `src/routes/_auth/sso-callback.tsx`, `src/routes/_fullscreen/{submit.$questionId,full-test,full-test.results}.tsx`
- `src/i18n/locales/{en,vi}/auth.json` và `common.json` (chuỗi hồ sơ `profile.*`)
- `src/routeTree.gen.ts` (tự sinh), `.env.example`, `package.json`, `test/use-wait-telemetry.test.ts` (chỉ chuỗi "clerk-token")
- `pnpm-lock.yaml` (gỡ `@clerk/clerk-react`)

**Xoá:** `src/app/auth-token-provider.tsx`. Nơi đang dùng: `_app`, `_fullscreen`, `admin`, `onboarding`, `shared.$shareToken`.

## Thiết kế

**Client**

```ts
createAuthClient({
  baseURL: API_BASE_URL,
  fetchOptions: {
    credentials: 'omit',                                  // mặc định của thư viện là 'include'
    auth: { type: 'Bearer', token: () => tokenStore.get() ?? '' },
    onSuccess: ({ response }) => {
      const token = response.headers.get('set-auth-token');
      if (token) tokenStore.set(token);
    },
  },
});
```

`setTokenGetter` gọi **một lần** ở `main.tsx`, thay cho `AuthTokenProvider`.

**Trạng thái phiên**

| Tình huống khi mở trang | `isLoaded` | `isSignedIn` |
| --- | --- | --- |
| Không có token | true ngay | false |
| Có token, server trả phiên | true | true |
| Có token, server trả `null` | true, **xoá token** | false |
| Có token, mạng lỗi / 5xx / 503 bảo trì | false, thử lại; hiện nút "Thử lại" sau vài lần | giữ token |

`useAuth()` trả `{ isLoaded, isSignedIn, userId }`, cùng hình dạng với Clerk, nên các guard chỉ đổi dòng import.

**401 từ API:** `handleUnauthorized` (`api-client.ts:33`) phải **xoá token trước** rồi mới chuyển trang. Nếu không, `_auth.tsx` thấy vẫn đăng nhập và đẩy ngược lại, tạo vòng lặp.

**Đổi người dùng:** đăng xuất hoặc token đổi sang user khác thì `queryClient.clear()`. Sự kiện `storage` đồng bộ các tab.

## Các bước

1. Token store, client, context, `main.tsx`. Bỏ kiểm tra `VITE_CLERK_PUBLISHABLE_KEY`.
2. Đổi import ở các guard và hook.
3. **Đăng nhập:** `signIn.email`; lỗi 401 dùng một câu chung. `EMAIL_NOT_VERIFIED` → nhắc mở hộp thư. Nút quên mật khẩu hiện gọi Clerk nhưng không có màn hình nhập mã; đổi thành link `/forgot-password`.
4. **Đăng ký:** một ô "Họ tên"; bỏ màn hình OTP. `token: null` → màn hình "Kiểm tra email". Email đã tồn tại → thông báo kèm link đăng nhập và quên mật khẩu.
5. **Quên/đặt lại:** `redirectTo = ${origin}/reset-password`. Luôn hiện cùng một câu dù email có tồn tại hay không. Trang đặt lại đọc `token` hoặc `error` từ URL, xoá khỏi thanh địa chỉ bằng `history.replaceState`, xong thì về đăng nhập.
6. **Google:** nonce 32 byte ngẫu nhiên. `sso-callback` đọc nonce và `returnUrl` từ `sessionStorage` **trước**, so nonce, xoá fragment, rồi mới đổi mã. Qua `sanitizeAuthReturnUrl`.
   - `sso-callback` nằm dưới `_auth.tsx`, nơi tự chuyển trang khi đã đăng nhập (dòng 26–30). Layout phải bỏ qua đường dẫn này, nếu không `returnUrl` bị mất.
   - Mã chỉ dùng một lần: chặn effect chạy hai lần.
   - `error=account_not_linked` → hướng dẫn đặt lại mật khẩu một lần rồi đăng nhập Google, nói rõ lần Google đầu tiên xoá mật khẩu đó và đăng xuất thiết bị khác, muốn dùng lại mật khẩu thì chọn Quên mật khẩu. Kèm nút sang quên mật khẩu.
7. **Hồ sơ:** một ô tên, tải ảnh qua `/user/avatar`, làm mới phiên sau khi lưu. Thêm dòng "Mã tài khoản" có nút sao chép (dùng để cấp admin).
8. **Turnstile:** chỉ nạp script khi có `VITE_TURNSTILE_SITE_KEY`. Mã dùng một lần, làm mới sau mỗi lần gửi lỗi.
9. Kiểm tra bộ lọc của Sentry và Facebook Pixel: `scrubSharedTokenFromSentryEvent` hiện chỉ lo `/shared`. Bổ sung `ott`, `token`, `nonce` và không bắn `PageView` ở `/reset-password`, `/sso-callback` (`main.tsx:44-47` gửi ngay khi tải trang, khi mã còn trên URL).
10. Trang quyền riêng tư (dòng 22, 56): bỏ Clerk; nói rõ dữ liệu tài khoản do WriteBuddy lưu và phiên lưu trên trình duyệt.
11. `admin-users-list.tsx:69`: đổi chữ "Clerk accounts", hiểu `universe: 'registered'`.

## Tiêu chí nghiệm thu

Chỉ đánh dấu mục đã kiểm chứng đúng như tiêu chí yêu cầu. "Kịch bản Node" là chạy module web thật với API local (30/30 mục đạt, 2026-12-24); nó không thấy giao diện nên không thay cho trình duyệt. Năm mục cuối đạt trên Staging ngày 2026-12-24, Chromium headless, bản `367d833`; số mục trong ngoặc là của [pha 6](phase-06-staging-rollout.md#kết-quả-nghiệm-thu-2026-12-24).

- [x] `git grep -il clerk -- apps/web` không còn kết quả; bundle trong `dist` không chứa `clerk`.
- [x] Đủ khoá i18n ở cả `en` và `vi`. So khoá của cả 7 namespace.
- [x] Chạy tay ở local với API thật: đăng ký → làm onboarding → đăng xuất → đăng nhập → quên mật khẩu (link in ra console API) → đặt lại → tab cũ bị đăng xuất ở lần gọi API kế tiếp. *(Mục 12) Local: cả chuỗi đạt tại `aaecf03`. Staging: chạy theo từng đoạn, không phải một chuỗi liền; báo cáo Staging không ghi bước hoàn thành onboarding. **Giới hạn:** link đặt lại dùng mã do Chief chèn sẵn vào D1, KHÔNG đi qua email thật.*
- [x] Tắt API rồi tải lại trang: không bị đăng xuất; bật lại thì tự vào được. *(Mục 13) Chặn request tới API ngay trong trình duyệt, không tắt API: vẫn ở `/questions`, còn token, có thông báo đang thử lại.*
- [x] Token hết hiệu lực: chuyển về đăng nhập đúng một lần, không lặp. *(Mục 14) Token bị thu hồi do đặt lại mật khẩu: một lần tải `/sign-in`, token bị xoá, đứng yên trong 12 giây theo dõi.*
- [x] Trang thanh toán vẫn nhận cập nhật SSE. *(Mục 15) Trang tự chuyển sang thành công, không tải lại. **Giới hạn:** webhook SePay là giả lập, không có giao dịch thật.*
- [x] Nonce sai: không gọi API đổi mã, hiện lỗi. *(Mục 16) 0 request tới `one-time-token/verify`, màn hình lỗi hiện. Chưa chạy đối chứng với nonce đúng.*

**Đóng pha:** năm mục bắt buộc 12–16 đã đạt trên Staging nên pha chuyển sang `completed`. Safari, Google và email thật chưa được thử; các việc đó nằm ở pha 6.

## File sửa ngoài danh sách

- `apps/web/index.html`: xoá mã dùng một lần khỏi URL trước khi Google Analytics đọc địa chỉ trang.
- `apps/web/src/app/auth/auth-session-controller.ts`, `auth-callback-url.ts`: tách logic thuần để test được.
- `packages/contracts/package.json`: thêm `"sideEffects": false`. Enum còn giá trị `'clerk'` cho `apps/api`; không có dòng này thì chữ đó lọt vào bundle web.

## Lệnh kiểm tra

```bash
pnpm --filter @writebuddy/web typecheck
pnpm --filter @writebuddy/web test
pnpm --filter @writebuddy/web build && ! grep -rqi clerk apps/web/dist
```

## Failure modes

| Tình huống | Khả năng × tác động | Phòng/kiểm chứng |
| --- | --- | --- |
| Vòng lặp chuyển trang khi token chết | vừa × cao | Test trạng thái phiên; kiểm tra tay |
| Trục trặc mạng làm mất đăng nhập | vừa × vừa | Chỉ xoá token khi server trả `null` hoặc 401 |
| Header `set-auth-token` không đọc được qua CORS | thấp × cao | Test CORS ở pha 2; thử trình duyệt thật ở pha 6 |
| Safari xoá `localStorage` sau 7 ngày không mở trang | vừa × thấp | Người dùng đăng nhập lại; phiên cũng chỉ 7 ngày |
| Trình duyệt trong app (Facebook, Zalo) bị Google chặn OAuth | vừa × vừa | Có từ thời Clerk; vẫn còn email + mật khẩu |

## Rollback

Revert commit của pha. Web Clerk cũ **không chạy** với API từ pha 2 trở đi: phải lùi cả API.
