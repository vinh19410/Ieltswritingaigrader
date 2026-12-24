---
phase: 5
title: "Chốt chặn phát hành, e2e và tài liệu"
status: completed
depends_on: [4]
---

# Pha 5 — Chốt chặn phát hành, e2e và tài liệu

## Trạng thái (2026-12-24)

- **Chốt chặn và script e2e:** đã commit ở `968b4b2` và `323d375`. Khai báo biến trong `turbo.json`, để chốt chạy cả khi gọi thẳng `turbo run build --filter=@writebuddy/web`, ở `d7a2e7e`.
- **Tài liệu:** đã sửa theo code. `docs/docker-hub-vps-deploy-runbook.md` được thêm vào phạm vi.
- **Kiểm thử của Tester tại `aaecf03`, đều đạt:** typecheck 10/10 task, build 7/7, lint migration, `test:deploy-workflow` 36/36, contracts 135, domain 4, db-d1 13, web 387, `apps/api` 1234, `apps/api-worker` 208; trình duyệt headless với API local 25/25.
- **Đóng pha tại `367d833`:** ô `pnpm test:e2e` đã đạt, mọi tiêu chí bên dưới đủ. `create-e2e-auth-state.mjs` đã chạy được với Staging; bộ e2e đầy đủ trên Staging thì chưa, xem mục 11 của [pha 6](phase-06-staging-rollout.md#kết-quả-nghiệm-thu-2026-12-24).

## Mục tiêu

Không ai vô tình đưa web Better Auth lên production khi API còn là VPS. E2E chạy lại được. Runbook đúng với hệ thống mới.

## File Ownership

**Tạo**
- `scripts/check-web-auth-backend.mjs`, `scripts/test/check-web-auth-backend.test.mjs`
- `scripts/create-e2e-auth-state.mjs`

`test:deploy-workflow` hiện chỉ chạy `validate-api-deploy-workflow.mjs`; nối thêm test của chốt để `pnpm test:ci` chạy nó.

**Sửa**
- `package.json` gốc (`deploy:web`, `test:deploy-workflow`), `apps/web/package.json` (script `build`)
- `tests/e2e/helpers/full-test-mock-routes.ts` (161), `scripts/setup-project-chrome-profile.mjs`
- `docs/cloudflare-migration-maintenance-runbook.md` (87, mục 5.1 cổng 2, 5.3), `docs/{system-architecture,codebase-summary,project-overview-pdr,project-roadmap,project-changelog,deployment-guide}.md`
- `apps/api-worker/README.md` (50–52, 81 và phần route/biến), `README.md`, `.env.example`
- `packages/domain/src/shared/admin-user-ids.ts` (chỉ chú thích dòng 2)

**Không đụng:** `deploy/maintenance/**` và `.github/workflows/**`. Miễn trừ `/clerk-webhook` phải còn đó khi production vẫn chạy VPS + Clerk.

## Các bước

### 1. Chốt chặn web production
`check-web-auth-backend.mjs` gọi `GET ${VITE_API_URL}/api/auth/ok`, timeout 10 giây, thử 3 lần. Chỉ đạt khi mã 200 **và** JSON `ok === true`.

| Nơi gọi | Khi nào chạy |
| --- | --- |
| `pnpm deploy:web` | luôn luôn, trước khi build |
| `apps/web` script `build` | chỉ khi `CF_PAGES_BRANCH=main` hoặc `WORKERS_CI_BRANCH=main` |

Hai biến này do Cloudflare đặt ([Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/), [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)). Build local, `develop` và Staging không bị ảnh hưởng. Thiếu `VITE_API_URL` → dừng, không dùng mặc định localhost.

Trong lúc bảo trì, Worker bảo trì trả 503 cho `/api/auth/*` (`deploy/maintenance/src/config.js:13`). Vì vậy cho phép `WEB_AUTH_GUARD_API_URL` trỏ thẳng vào host của Hono Worker; script in rõ đang dùng địa chỉ nào.

**Giới hạn:** chạy tay `vite build` rồi `wrangler deploy` trong `apps/web` sẽ đi vòng qua chốt. Quy tắc "không merge vào `main`" vẫn là lớp chính.

### 2. Runbook
- Cổng 2 mới: **không** deploy web từ `develop` trước khi chuyển API. Thứ tự: bật bảo trì → sao lưu D1 → migrate → deploy API → `ACTIVE_BACKEND = "hono"` → deploy web (qua chốt) → thử đăng nhập → tắt bảo trì. Mục 5.3 bước 2 đang gộp chuyển backend và tắt bảo trì làm một; phải tách ra.
- **Thử đăng nhập trong lúc bảo trì chỉ làm được từ IP nằm trong `bypassIps`.** Web gọi API với `credentials: 'omit'` nên cookie bypass không được gửi, và preflight bị Worker bảo trì trả lời trước khi xét bypass (`deploy/maintenance/src/worker.js:149-165`). Khi thử từ IP này, kiểm tra luôn khoá trong `auth_rate_limits` là IP thật: request đi qua Service Binding, tôi chưa kiểm chứng `cf-connecting-ip` còn nguyên **[UNVERIFIED]**.
- Tạo tag trước cutover trỏ vào commit web Clerk cuối của `main` (hiện là `c803ccd`); Git Manager làm khi Chief yêu cầu.
- Rollback phải lùi **cả đôi**: `ACTIVE_BACKEND = "vps"` và deploy lại web từ tag, với `VITE_CLERK_PUBLISHABLE_KEY`. Tài khoản tạo sau cutover không tồn tại bên Clerk.
- Giữ tài khoản Clerk và secret trên VPS tới hết 14 ngày dự phòng. Sau đó mới gỡ miễn trừ `/clerk-webhook`, `apps/api` và các phần Clerk trong `packages/domain`.
- Dòng 87 đang mô tả form web gọi thẳng Clerk; giờ form gọi `/api/auth/*` nên `scope: "login"` chặn được, miễn là request đi qua edge.

### 3. E2E
- Mock: `**/api/auth/get-session` trả phiên giả và đặt token vào `localStorage` bằng `addInitScript`.
- `create-e2e-auth-state.mjs`: đọc `E2E_API_URL`, `E2E_WEB_ORIGIN`, `E2E_USER_EMAIL`, `E2E_USER_PASSWORD` từ môi trường, đăng nhập, ghi `storageState` vào `.playwright/auth/writebuddy-storage-state.json` với quyền 600. Không in token. Từ chối chạy nếu host là `writebuddy.io.vn` hoặc `api.writebuddy.io.vn`. Kiểm tra `.playwright/` đã nằm trong `.gitignore`.

### 4. Tài liệu
Phần mô tả VPS và `apps/api` **giữ nguyên Clerk**; ghi rõ "API VPS (Clerk)" và "API Worker (Better Auth)". Thêm quy trình cấp admin đầu tiên từ [plan.md](plan.md), mục (f), kèm lời cấm tra ID theo email.

## Tiêu chí nghiệm thu

- [x] Chốt chạy với API production hiện tại → thoát khác 0. Đã chạy ngày 2026-12-24: HTTP 404, mã thoát 1.
- [x] Chốt chạy với API local → thoát 0. Test có đủ: 404, 503, HTML 200, JSON sai, timeout. Ngày 2026-12-24: chạy với `apps/api-worker` thật qua `wrangler dev`, mã thoát 0; `check-web-auth-backend.test.mjs` đạt 26/26, có đủ năm trường hợp.
- [x] `CF_PAGES_BRANCH=main` và `WORKERS_CI_BRANCH=main` kích hoạt chốt; nhánh khác thì không. Test `command line: main is checked, other branches and local builds are not` đạt với cả hai biến.
- [x] `pnpm test:e2e` xanh với `PLAYWRIGHT_AUTH_STATE=none`. Ngày 2026-12-24 tại `367d833`: 2/2 đạt (Chromium, `tests/e2e/full-test.spec.ts`). Các route API được giả lập, nên kết quả này **không** chứng minh đăng nhập thật; phần đó là pha 6.
- [x] Mọi chỗ còn chữ Clerk trong `docs/` và README đều nói về API VPS, việc chuyển đổi hoặc lịch sử.

## Lệnh kiểm tra

```bash
node --test scripts/test/check-web-auth-backend.test.mjs
VITE_API_URL=https://api.writebuddy.io.vn node scripts/check-web-auth-backend.mjs; test $? -ne 0
PLAYWRIGHT_AUTH_STATE=none pnpm test:e2e
pnpm test:ci
git grep -il clerk -- ':!apps/api' ':!plans' ':!docs/journals' ':!pnpm-lock.yaml'
```

## Failure modes

| Tình huống | Khả năng × tác động | Phòng/kiểm chứng |
| --- | --- | --- |
| Ai đó merge `main` sớm và Cloudflare tự build | vừa × cao | Chốt làm build thất bại; theo hiểu biết của tôi bản cũ vẫn phục vụ, nên xác nhận trong dashboard |
| Chốt chặn nhầm khi API chập chờn | thấp × vừa | Thử 3 lần, thông báo nêu mã trả về |
| Rollback chỉ lùi API, quên web | vừa × cao | Runbook ghi thành một bước duy nhất |

## Rollback

Revert commit. Pha này không đổi hành vi lúc chạy của ứng dụng.
