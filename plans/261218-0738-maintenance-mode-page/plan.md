---
title: "Kế hoạch triển khai Trang Bảo Trì (VPS → Cloudflare Migration) cho WriteBuddy"
description: "Kiến trúc tích hợp trực tiếp vào repo WriteBuddy (apps/web + deploy/maintenance), phân quyền file độc quyền (<200 LOC/file), cơ chế bảo vệ API 503 an toàn, ma trận kiểm thử, failure modes và lộ trình cutover/rollback."
status: pending
priority: P1
effort: 6h
repo: /data/projects/Ieltswritingaigrader
tags: [writebuddy, maintenance-mode, cloudflare-workers, caddy, tanstack-router, zustand, i18n, security]
created: 2026-12-18
---

# Kế hoạch triển khai: Trang Bảo Trì (VPS → Cloudflare Migration)

- **Repository mục tiêu:** `/data/projects/Ieltswritingaigrader`
- **Thư mục kế hoạch & báo cáo:** `/data/projects/Ieltswritingaigrader/plans/261218-0738-maintenance-mode-page/`
- **Tài liệu nền tham chiếu:**
  - Kiến trúc Edge/Worker nền: `/data/projects/writebuddy-maintenance-page/plans/maintenance-page-plan.md`
  - Đặc tả UI/UX nền: `/data/projects/writebuddy-maintenance-page/plans/design-spec.md`
- **Giá trị mặc định đã chốt:**
  - Ngôn ngữ mặc định: Tiếng Việt (`vi`), đồng bộ với `i18next` (`localStorage` key `'locale'`), chuyển đổi `VI | EN`.
  - Nhận diện thương hiệu: Tái sử dụng `<WriteBuddyLogo />` / `<WriteBuddyIcon />` (`#6366F1` nền indigo + nét chữ `W` trắng).
  - Thông tin hỗ trợ (`supportEmail` / `supportUrl`): mặc định `""` (chuỗi rỗng — **tuyệt đối không hardcode email giả**), tự động ẩn gọn khỏi footer khi trống.
  - Zero new npm packages trong cả `apps/web` và `deploy/maintenance` (tái sử dụng stack sẵn có của `apps/web`; `deploy/maintenance` nằm ngoài `pnpm-workspace.yaml`, dùng ES Module thuần + `node --test`).

---

## 1. Kiến trúc tổng thể (Defense-in-Depth 2 lớp)

Hạ tầng WriteBuddy thực tế gồm:
- **Frontend (`apps/web`):** Vite 6 + React 18 + TanStack Router (`autoCodeSplitting: true`, `routeTree.gen.ts`) + TanStack Query + Zustand + Tailwind v4 + Clerk (`@clerk/clerk-react`) + `i18next`, triển khai Cloudflare Workers Static Assets (`apps/web/wrangler.toml`, `not_found_handling = "single-page-application"`).
- **Backend (`apps/api`):** NestJS 11 + MongoDB 7, `GET /health` (`apps/api/src/app.controller.ts`) trả `{ ok: true, service: 'writebuddy-api', mongo: 'connected' | 'disconnected', uptime, checkedAt }`, chạy trên VPS `116.118.9.81` (`deploy/vps-docker-compose.yml`, bind `127.0.0.1:9001`) đứng sau reverse proxy **Caddy** (`api.writebuddy.io.vn`).
- **Ràng buộc nghiệp vụ quan trọng:** `docs/deployment-guide.md` xác nhận lỗi sinh bài mẫu Task 2 (hoặc visual Task 1 không hợp lệ) có thể trả HTTP `503` nghiệp vụ. Do đó phát hiện bảo trì phía client **phải có chữ ký tường minh**, tuyệt đối không kích hoạt theo mọi HTTP `503`.

### 1.1. Sơ đồ luồng phối hợp 2 lớp (In-App + Edge/VPS)

```mermaid
flowchart TD
    User["User Browser (writebuddy.io.vn / app.writebuddy.vn)"] --> Edge{"Edge / Cloudflare Worker (Optional Cutover Layer)"}
    Edge -- "MAINTENANCE_MODE=true & no bypass" --> Edge503["503 HTML (CSP nonce, X-WriteBuddy-Maintenance: 1)"]
    Edge -- "Pass-through / Static Assets" --> WebApp["apps/web (TanStack Router SPA)"]

    WebApp --> PubRoute{"Public route? (/, /terms, /privacy, /maintenance)"}
    PubRoute -- "Guest on / or /terms, /privacy" --> Landing["Landing / Legal Page"]
    PubRoute -- "/maintenance" --> MaintPreview["<MaintenancePage /> (Always previewable)"]
    PubRoute -- "Auth/App routes or Signed-in on /" --> Gate{"<MaintenanceGate>"}

    Gate -- "Bypass active (?maintenance_bypass -> sessionStorage)" --> AppChildren["Render Clerk / AppShell / AdminShell"]
    Gate -- "VITE_MAINTENANCE_MODE=true OR runtimeActive=true" --> MaintUI["<MaintenancePage /> (Chặn mount Clerk & API queries)"]
    Gate -- "Normal mode" --> AppChildren

    AppChildren --> AuthFetch["api-client.ts authFetch() -> api.writebuddy.io.vn"]
    AuthFetch --> Proxy{"Cloudflare Worker / VPS Caddy"}
    Proxy -- "Maintenance ON" --> Api503["503 JSON {maintenance:true} + Header X-WriteBuddy-Maintenance: 1 + CORS Expose-Headers"]
    Proxy -- "Normal" --> NestAPI["NestJS API (127.0.0.1:9001)"]
    NestAPI -- "Task 2 sample-essay failure" --> Biz503["503 JSON (NO maintenance header/flag)"]

    Api503 --> Detect{"detectMaintenanceResponse(res)"}
    Biz503 --> Detect
    Detect -- "Header==1 OR body.maintenance===true" --> Store["useMaintenanceStore.activateRuntimeMaintenance()"]
    Store --> Gate
    Detect -- "Ordinary 503" --> CallerErr["Trả res về caller (KHÔNG bật maintenance)"]

    MaintUI -- "Click 'Kiểm tra lại trạng thái'" --> Recovery["GET ${API_BASE_URL}/health (no-store, 5s timeout)"]
    Recovery -- "200 + ok:true + mongo:'connected' + no maint flag" --> Restored["UI Restored -> 'Đăng nhập ngay' / 'Về trang chủ'"]
```

---

## 2. Cấu trúc file & Phân quyền sở hữu độc quyền (Disjoint File Ownership)

Mọi file code mới tuân thủ `CLAUDE.md`: đặt tên `kebab-case`, mô-đun hóa chặt **`< 200` dòng mỗi file**, 0 gói npm mới.

### 2.1. Ma trận phân quyền theo pha

Không có hai tác vụ song song nào ghi trùng một file (đường dẫn tính từ `/data/projects/Ieltswritingaigrader/`):

| Pha | Phụ thuộc | Vai trò sở hữu | Danh sách file được phép tạo / chỉnh sửa | Ghi chú biên giới |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | Không | `Planner (WriteBuddy)` | `plans/261218-0738-maintenance-mode-page/plan.md` | Chỉ lập kế hoạch; không sửa code hay docs khác. |
| **Phase 1** | Phase 0 | `Fullstack Dev (WriteBuddy)` | **Part A (`apps/web`):**<br>• `apps/web/src/app/maintenance-config.ts` *(mới, ~140 LOC)*<br>• `apps/web/src/app/maintenance-store.ts` *(mới, ~60 LOC)*<br>• `apps/web/src/app/maintenance-recovery.ts` *(mới, ~80 LOC)*<br>• `apps/web/src/app/api-client.ts` *(sửa tối thiểu trong `authFetch` + export `detectMaintenanceResponse`)*<br>• `apps/web/src/app/components/maintenance-hero-svg.tsx` *(mới, ~110 LOC)*<br>• `apps/web/src/app/components/maintenance-stepper.tsx` *(mới, ~120 LOC)*<br>• `apps/web/src/app/components/maintenance-page.tsx` *(mới, ~185 LOC)*<br>• `apps/web/src/app/components/maintenance-gate.tsx` *(mới, ~75 LOC)*<br>• `apps/web/src/routes/maintenance.tsx` *(mới, ~20 LOC)*<br>• `apps/web/src/routes/_auth.tsx` *(bọc `MaintenanceGate`)*<br>• `apps/web/src/routes/_app.tsx` *(bọc `MaintenanceGate`)*<br>• `apps/web/src/routes/_fullscreen.tsx` *(bọc `MaintenanceGate`)*<br>• `apps/web/src/routes/onboarding.tsx` *(bọc `MaintenanceGate`)*<br>• `apps/web/src/routes/admin.tsx` *(bọc `MaintenanceGate`)*<br>• `apps/web/src/routes/shared.$shareToken.tsx` *(bọc `MaintenanceGate`)*<br>• `apps/web/src/routes/index.tsx` *(bọc nhánh `isSignedIn`)*<br>• `apps/web/src/routeTree.gen.ts` *(regenerate qua `pnpm --filter @writebuddy/web build`)*<br>• `apps/web/src/i18n/locales/vi/maintenance.json` *(mới)*<br>• `apps/web/src/i18n/locales/en/maintenance.json` *(mới)*<br>• `apps/web/src/i18n/index.ts` *(đăng ký namespace `maintenance`)*<br>• `apps/web/.env.example` *(thêm mẫu `VITE_MAINTENANCE_*`)*<br>• `apps/web/test/maintenance-config.test.ts` *(mới, ~150 LOC)*<br>• `apps/web/test/maintenance-api-detection.test.ts` *(mới, ~160 LOC)*<br>• `apps/web/test/maintenance-ui.test.tsx` *(mới, ~160 LOC)*<br>**Part B (`deploy/maintenance`):**<br>• `deploy/maintenance/package.json` *(mới)*<br>• `deploy/maintenance/src/config.js` *(mới, ~130 LOC)*<br>• `deploy/maintenance/src/security.js` *(mới, ~95 LOC)*<br>• `deploy/maintenance/src/template-styles.js` *(mới, ~165 LOC)*<br>• `deploy/maintenance/src/template-client-script.js` *(mới, ~145 LOC)*<br>• `deploy/maintenance/src/template.js` *(mới, ~135 LOC)*<br>• `deploy/maintenance/src/worker.js` *(mới, ~175 LOC)*<br>• `deploy/maintenance/scripts/build-html.mjs` *(mới, ~65 LOC)*<br>• `deploy/maintenance/public/maintenance.html` *(sinh tự động bởi script)*<br>• `deploy/maintenance/wrangler.toml` *(mới)*<br>• `deploy/maintenance/Caddyfile.maintenance.example` *(mới)*<br>• `deploy/maintenance/tests/worker.test.mjs` *(mới, ~190 LOC)*<br>• `deploy/maintenance/tests/template.test.mjs` *(mới, ~120 LOC)* | Không sửa `plans/*`, `docs/*`, `deploy/maintenance/README.md`, `apps/api/*`, `pnpm-lock.yaml`, `package.json` gốc. Mọi file code mới `< 200` LOC. Nếu `maintenance-page.tsx` vượt 185 LOC, tách thêm `apps/web/src/app/components/maintenance-eta-card.tsx` (~70 LOC). |
| **Phase 2A** *(song song)* | Phase 1 | `Tester (WriteBuddy)` | `plans/261218-0738-maintenance-mode-page/reports/qa-report.md` | Read-only với mã nguồn; chạy toàn bộ lệnh xác minh & ma trận test mục 6. |
| **Phase 2B** *(song song)* | Phase 1 | `Code Reviewer (WriteBuddy)` | `plans/261218-0738-maintenance-mode-page/reports/code-review-report.md` | Read-only với mã nguồn; rà soát API 503 guard, XSS/CSP, constant-time compare, CORS expose headers, LOC `< 200`, Caddy syntax. |
| **Phase 2C** *(song song)* | Phase 1 | `Docs Manager (WriteBuddy)` | `deploy/maintenance/README.md`<br>`docs/cloudflare-migration-maintenance-runbook.md` | Read-only với code/test; viết tài liệu cấu hình, preview `/maintenance`, cutover VPS Caddy → Cloudflare Worker & rollback. |

---

## 3. Đặc tả kỹ thuật chi tiết — Part A (`apps/web`)

### 3.1. `apps/web/src/app/maintenance-config.ts` (`< 160` LOC)

Export các kiểu và hàm thuần (không phụ thuộc trực tiếp vào `window` toàn cục để test dễ dàng trên Node):

1. **Biến môi trường hỗ trợ (khai báo mẫu kèm comment trong `apps/web/.env.example`):**
   - `VITE_MAINTENANCE_MODE`: mặc định `"false"`. Chỉ bật khi giá trị chuẩn hóa lowercase là `"true"` (hoặc boolean `true`).
   - `VITE_MAINTENANCE_END_TIME`: chuỗi ISO-8601 UTC (ví dụ `2026-12-18T10:00:00Z`). Xác thực bằng `Date.parse()`; rỗng/sai định dạng → `null`.
   - `VITE_MAINTENANCE_STEP`: số nguyên `1..4`, mặc định `2` (clamp `Math.min(4, Math.max(1, parsed))`).
   - `VITE_MAINTENANCE_MESSAGE_VI`: chuỗi tùy chỉnh tiếng Việt (trim, cắt tối đa 500 ký tự; rỗng → dùng copy mặc định từ i18n).
   - `VITE_MAINTENANCE_MESSAGE_EN`: chuỗi tùy chỉnh tiếng Anh (trim, cắt tối đa 500 ký tự; rỗng → dùng copy mặc định từ i18n).
   - `VITE_MAINTENANCE_SUPPORT_EMAIL`: mặc định `""` (**không dùng email giả**). Kiểm tra regex `^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$`; không hợp lệ → `""`.
   - `VITE_MAINTENANCE_SUPPORT_URL`: mặc định `""`. Sanitize bằng `new URL()`, chỉ chấp nhận `https:` hoặc `http:`; scheme khác (`javascript:`, `data:`) → `""`.
   - `VITE_MAINTENANCE_BYPASS_KEY`: mặc định `""`. Chuỗi rỗng hoặc chỉ chứa khoảng trắng **tuyệt đối không bao giờ khớp**.
2. **Cơ chế Ops Bypass trên client (`resolveMaintenanceBypass`):**
   - Key lưu trữ: `MAINTENANCE_BYPASS_STORAGE_KEY = 'wb_maintenance_bypass'`.
   - Nếu `config.bypassKey.length === 0` → trả `false` ngay lập tức.
   - Đọc `URLSearchParams(location.search).get('maintenance_bypass')`:
     - Nếu bằng `'clear'`: xóa key khỏi `sessionStorage` (`try/catch`), gọi `history.replaceState(null, '', cleanUrl)` để xóa query param `maintenance_bypass` (giữ nguyên các param khác và `hash`), trả `false`.
     - Nếu khớp chính xác `config.bypassKey`: lưu `config.bypassKey` vào `sessionStorage`, xóa query param qua `history.replaceState` (tránh lộ key qua thanh địa chỉ/history/Referer), trả `true`.
     - Nếu có param nhưng sai key: trả `false` (không ghi storage).
   - Nếu không có query param: đọc `sessionStorage.getItem(MAINTENANCE_BYPASS_STORAGE_KEY)` trong `try/catch`, trả `stored === config.bypassKey` (đổi key ở lần build mới tự động vô hiệu session cũ).
3. **Hàm thuần `computeMaintenanceEta(endTimeIso: string | null, nowMs = Date.now())`:**
   - Trả `{ mode: 'no-eta' | 'countdown' | 'overrun', hours: string, minutes: string, seconds: string, endTimeIso: string | null }`.
   - Nếu `endTimeIso === null` hoặc `Number.isNaN(Date.parse(endTimeIso))` → `mode: 'no-eta'`.
   - Nếu `endMs - nowMs <= 0` → `mode: 'overrun'`, `hours: '00'`, `minutes: '00'`, `seconds: '00'` (**không bao giờ trả số âm hay `NaN`**).
   - Nếu `remainingMs > 0`: `totalSec = Math.ceil(remainingMs / 1000)` → `hours = String(Math.floor(totalSec / 3600)).padStart(2, '0')` (hỗ trợ `> 99h` không cắt số), `minutes`, `seconds` zero-padded 2 chữ số.

### 3.2. `apps/web/src/app/maintenance-store.ts` (`< 70` LOC)

- Dùng `create` từ `zustand` (cùng pattern `apps/web/src/app/app-flow-store.ts`).
- Export kiểu `RuntimeMaintenancePayload`:
  ```ts
  export interface RuntimeMaintenancePayload {
    estimatedEndTime?: string | null;
    step?: number | null;
    messageVi?: string | null;
    messageEn?: string | null;
    retryAfterSeconds?: number | null;
  }
  ```
- Export `useMaintenanceStore`:
  - State: `runtimeActive: boolean`, `estimatedEndTime: string | null`, `step: number | null`, `messageVi: string | null`, `messageEn: string | null`, `retryAfterSeconds: number | null`, `detectedAt: number | null`.
  - Actions:
    - `activateRuntimeMaintenance(payload?: RuntimeMaintenancePayload)`: đặt `runtimeActive: true`, sanitize `step` (`1..4` nếu hợp lệ) và `estimatedEndTime` (`Date.parse` hợp lệ), cập nhật `detectedAt: Date.now()`.
    - `clearRuntimeMaintenance()`: reset toàn bộ về trạng thái ban đầu (`runtimeActive: false`).

### 3.3. `apps/web/src/app/maintenance-recovery.ts` (`< 90` LOC)

- Độc lập với `api-client.ts` (tránh circular import); đọc `VITE_API_URL ?? 'http://localhost:9001'`.
- Export `checkMaintenanceRecovery(options?: { apiBaseUrl?: string; fetchImpl?: typeof fetch; timeoutMs?: number })`:
  - Dùng `AbortController` với timeout mặc định `5000ms`.
  - Gọi `GET ${baseUrl}/health` với `cache: 'no-store'`, `headers: { Accept: 'application/json', 'ngrok-skip-browser-warning': '1' }`, `signal`.
  - Phân định kết quả rõ ràng:
    - Trả `{ status: 'restored' }` **CHỈ KHI**: `res.ok` (HTTP 200), `res.headers.get('X-WriteBuddy-Maintenance') !== '1'`, parse JSON thành công với `body.maintenance !== true && body.ok === true && body.mongo === 'connected'`.
    - Trả `{ status: 'still_maintenance', payload }` khi `res.status === 503` HOẶC có header `X-WriteBuddy-Maintenance: 1` HOẶC `body.maintenance === true` HOẶC `body.mongo !== 'connected'`.
    - Trả `{ status: 'network_error' }` khi `fetch` throw (offline / DNS / timeout / CORS khi VPS đang tắt) — UI xử lý điềm tĩnh như vẫn đang chuyển đổi, không hiển thị lỗi đỏ hay stack trace.

### 3.4. Chỉnh sửa tối thiểu trong `apps/web/src/app/api-client.ts`

Không tái cấu trúc file `api-client.ts` hiện hữu (1094 dòng); chỉ bổ sung đúng hai điểm:
1. **Export hàm thuần `detectMaintenanceResponse(res: Response): Promise<RuntimeMaintenancePayload | null>`:**
   - Fast-path: `if (res.status !== 503) return null;`.
   - Kiểm tra header tường minh: `const hasHeader = res.headers.get('X-WriteBuddy-Maintenance') === '1'`.
   - Đọc JSON an toàn bằng `res.clone().json().catch(() => null)` (chỉ parse khi `content-type` chứa `json` hoặc `hasHeader` là `true`, dùng `.clone()` để không tiêu thụ stream của caller).
   - Kiểm tra cờ body: `const hasBodyFlag = Boolean(body && typeof body === 'object' && (body as Record<string, unknown>).maintenance === true)`.
   - **Cổng bảo vệ bắt buộc (API 503 Guard):** Nếu `!hasHeader && !hasBodyFlag` → trả về **`null`**.
     - *Xác nhận an toàn với lỗi nghiệp vụ hiện có:* Lỗi `503` của Task 2 sample-essay generation (`{ statusCode: 503, message: "Sample essay generation failed" }`) và Task 1 visual fail-closed không có header `X-WriteBuddy-Maintenance: 1` và không có `maintenance: true` → trả `null`, **tuyệt đối không bật màn hình bảo trì**.
   - Khi `hasHeader || hasBodyFlag`: trích xuất `estimatedEndTime`, `step`, `messageVi` (`body.message`), `messageEn` (`body.messageEn`), `retryAfterSeconds` (`body.retryAfter`) và trả về `RuntimeMaintenancePayload`.
2. **Hook trong `authFetch(input, init)`:**
   ```ts
   const res = await fetch(input, merged)
   handleUnauthorized(res)
   if (res.status === 503) {
     const maintenance = await detectMaintenanceResponse(res)
     if (maintenance) {
       useMaintenanceStore.getState().activateRuntimeMaintenance(maintenance)
     }
   }
   return res
   ```

### 3.5. Hệ thống Component UI (`apps/web/src/app/components/`)

Tất cả tuân thủ `plans/design-spec.md` + đồng bộ bảng màu indigo thương hiệu WriteBuddy (`#6366F1` / `#4F46E5`) + Tailwind v4 (`apps/web/src/styles/theme.css`), hỗ trợ light/dark (`dark:` variants), responsive từ `320px` đến `1920px`, WCAG 2.1 AA:

1. **`maintenance-hero-svg.tsx` (`< 120` LOC):**
   - Inline SVG `viewBox="0 0 360 128"`, `aria-hidden="true"`, `focusable="false"`.
   - 3 vùng trực quan: VPS Server Rack (trái) → Data Transfer Conduit với mũi tên & packet dots động (giữa) → Cloudflare Edge Cloud Node với lõi amber chuyển emerald khi `restored` (phải).
   - Tông màu indigo WriteBuddy `#6366F1` / `#4F46E5` (dark `#818CF8`) + amber `#D97706`/`#F59E0B` + emerald `#059669`/`#34D399`.
   - Hỗ trợ `prefers-reduced-motion` (`motion-reduce:animate-none`).
2. **`maintenance-stepper.tsx` (`< 130` LOC):**
   - `<ol aria-label={t('stepper.ariaLabel')}>` gồm 4 bước: (1) Tạm khóa đăng nhập, (2) Chuyển dữ liệu lên Cloudflare, (3) Kiểm tra hệ thống, (4) Mở lại dịch vụ.
   - Trạng thái mỗi bước: `completed` (`step < activeStep || restored`, icon dấu tích), `active` (`step === activeStep && !restored`, `aria-current="step"`, badge `"Đang thực hiện"` / `"In progress"`), `upcoming` (`step > activeStep`).
   - Responsive: `>= 640px` (`sm:grid-cols-4`) nằm ngang với thanh nối; `< 640px` (xuống tới `320px`) timeline dọc không cắt chữ, không tràn ngang.
3. **`maintenance-page.tsx` (`< 195` LOC; nếu vượt 185 LOC tách `maintenance-eta-card.tsx`):**
   - **Header:** Tái sử dụng `<WriteBuddyLogo size={32} />` (bên trái) + nút chuyển `VI | EN` (`role="group"`, `aria-pressed`) đồng bộ trực tiếp `i18n.changeLanguage(next)` (lưu `localStorage` `'locale'`) và cập nhật `document.documentElement.lang` + `document.title` trong `useEffect`.
   - **Thân card:** `<MaintenanceHeroSvg restored={isRestored} />`, Live Status Pill (amber chấm pulse khi bảo trì → emerald khi `restored`), `<h1>` + copy trấn an người dùng đăng nhập WriteBuddy IELTS Writing (bài viết, điểm chấm, tài khoản an toàn tuyệt đối).
   - **Countdown / ETA Card (3 trạng thái + ẩn khi `restored`):** dùng `computeMaintenanceEta()` cập nhật mỗi 1s qua `setInterval` (tự `clearInterval` khi chuyển `overrun` hoặc unmount):
     - `countdown`: hiển thị `HH : MM : SS` (`tabular-nums`) + giờ hoàn tất địa phương qua `Intl.DateTimeFormat`.
     - `no-eta`: tiêu đề + mô tả đang nâng cấp (không hiện `00:00:00` hay `NaN`).
     - `overrun`: `"Đang hoàn tất những bước cuối cùng"` (không bao giờ hiện số âm).
   - **`<MaintenanceStepper activeStep={effectiveStep} restored={isRestored} />`**.
   - **Interactive Action Area (4 trạng thái `idle` | `checking` | `still_maintenance` | `restored`):**
     - Nút `"Kiểm tra lại trạng thái"` (`min-h-12`, `disabled` + `aria-busy="true"` khi `checking`) gọi `checkMaintenanceRecovery()`.
     - Vùng thông báo `role="status" aria-live="polite" aria-atomic="true"` ghi mốc giờ kiểm tra `HH:MM:SS` cho `still_maintenance` / `network_error`.
     - Khi `restored`: hiện banner thành công emerald + 2 CTA rõ ràng:
       - Primary `"Đăng nhập ngay"` (`/sign-in`): nếu kích hoạt qua runtime `503`, gọi `clearRuntimeMaintenance()` rồi điều hướng `/sign-in`; nếu kích hoạt qua build-time `VITE_MAINTENANCE_MODE=true`, dùng `window.location.assign('/sign-in')` để tải bundle mới sau redeploy.
       - Secondary `"Về trang chủ"` (`/`): quay về Landing Page.
   - **Footer:** Tự động ẩn khối liên hệ hỗ trợ khi cả `supportEmail` và `supportUrl` đều rỗng (căn giữa badge `HTTP 503` không để lại dấu phân cách thừa).
4. **`maintenance-gate.tsx` (`< 80` LOC):**
   - Kết hợp `envConfig = getMaintenanceEnvConfig()`, `runtime = useMaintenanceStore()`, `bypassActive = resolveMaintenanceBypass(envConfig)`.
   - Khi `!bypassActive && (envConfig.enabled || runtime.runtimeActive)`: trả trực tiếp `<MaintenancePage ... />` (ưu tiên metadata `runtime` nếu có, giữ `supportEmail`/`supportUrl` từ `envConfig`) và **không render `children`**, ngăn hoàn toàn Clerk form, `AuthTokenProvider`, `ProductDeviceGuard`, `OnboardingGuard`, `AdminGate` và mọi TanStack Query mount/gọi API.

### 3.6. Route Wiring & i18n (`apps/web/src/routes/` & `apps/web/src/i18n/`)

| Route file | Chiến lược tích hợp | Lý do & Bảo vệ tương thích |
| :--- | :--- | :--- |
| `routes/maintenance.tsx` *(mới)* | `createFileRoute('/maintenance')` luôn render `<MaintenancePage />` | Cho phép đội ngũ mở xem trước UI trực tiếp tại `/maintenance` bất kể `VITE_MAINTENANCE_MODE` đang bật hay tắt. |
| `routes/_auth.tsx` | `<MaintenanceGate><AuthLayoutInner /></MaintenanceGate>` | Chặn `/sign-in`, `/sign-up`, `/sso-callback` ngay lớp ngoài cùng trước `useAuth()` redirect và `<CustomSignInForm />`. |
| `routes/_app.tsx` | `<MaintenanceGate><AppLayoutInner /></MaintenanceGate>` | Bọc NGOÀI `AuthTokenProvider`, `ProductDeviceGuard`, `OnboardingGuard`, `AppShell` → user mobile (`320px`) vẫn thấy trang bảo trì, và không phá vỡ `test/product-device-guard.test.ts`. |
| `routes/_fullscreen.tsx` | `<MaintenanceGate><FullscreenLayoutInner /></MaintenanceGate>` | Chặn `/full-test`, `/plans`, `/checkout`, `/submit/*` trước `AuthTokenProvider` & `ProductDeviceGuard`. |
| `routes/onboarding.tsx` | `<MaintenanceGate><OnboardingLayoutInnerWrapper /></MaintenanceGate>` | Chặn `AuthTokenProvider` và `useQuery(onboardingStatusQueryOptions())`. |
| `routes/admin.tsx` | `<MaintenanceGate><AdminLayoutInner /></MaintenanceGate>` | Chặn `AdminGate` (`GET /admin/me`); Admin dùng `?maintenance_bypass=<key>` để kiểm tra hệ thống trong giờ bảo trì. |
| `routes/shared.$shareToken.tsx` | `<MaintenanceGate><SharedSubmissionInner /></MaintenanceGate>` | Chặn redirect `/sign-in` và `useQuery(sharedSubmissionQueryOptions())` trong giờ bảo trì. |
| `routes/index.tsx` | Giữ `LandingPage` cho khách (`!isSignedIn`); với nhánh `isSignedIn`, render `<MaintenanceGate><SignedInRedirectToQuestions /></MaintenanceGate>` | Khách chưa đăng nhập vẫn đọc được Landing `/`, `/terms`, `/privacy` (bấm Đăng nhập sẽ vào `/sign-in` gặp trang bảo trì); user đã đăng nhập mở `/` thấy ngay `<MaintenancePage />` sạch sẽ, không redirect loop hay lỗi API. |
| `routes/terms.tsx`, `routes/privacy.tsx` | **Không bọc** | Giữ trang pháp lý luôn truy cập được. |

- **Bắt buộc regenerate route tree:** Sau khi thêm `routes/maintenance.tsx`, chạy `pnpm --filter @writebuddy/web build` để `@tanstack/router-plugin/vite` cập nhật `apps/web/src/routeTree.gen.ts` trước khi chạy `typecheck`.
- **i18n:** Tạo `apps/web/src/i18n/locales/vi/maintenance.json` và `apps/web/src/i18n/locales/en/maintenance.json` (đầy đủ toàn bộ key theo bảng copy song ngữ ở `design-spec.md`, có tinh chỉnh ngữ cảnh WriteBuddy IELTS Writing + nút `action.goHome`), đăng ký namespace `maintenance` vào `apps/web/src/i18n/index.ts`.

---

## 4. Đặc tả kỹ thuật chi tiết — Part B (`deploy/maintenance/`)

Đặt cạnh `deploy/vps-docker-compose.yml`, nằm ngoài `pnpm-workspace.yaml` (không làm thay đổi `pnpm-lock.yaml`, zero runtime dependencies, chạy & test trực tiếp bằng Node `>= 22.13` / hiện trường `v24.24.0`).

### 4.1. Kiến trúc mô-đun (`< 200` LOC mỗi file)

1. **`deploy/maintenance/package.json`:** `"type": "module"`, `"private": true`, không có `dependencies`/`devDependencies`, scripts:
   - `"build": "node scripts/build-html.mjs"`
   - `"check:sync": "node scripts/build-html.mjs --check"`
   - `"test": "node --test tests/*.test.mjs"`
   - `"verify": "npm run check:sync && npm test"`
2. **`deploy/maintenance/src/config.js` (`< 140` LOC):**
   - Default WriteBuddy: `appName: "WriteBuddy"`, `defaultLang: "vi"`, `supportEmail: ""`, `statusUrl: ""`, `step: 2`, `totalSteps: 4`, `scope: "all"`.
   - `loginPaths` mặc định khớp chính xác route Clerk/WriteBuddy: `["/sign-in", "/sign-up", "/sso-callback", "/login", "/signin", "/register", "/forgot-password", "/auth/*", "/oauth/*", "/api/auth/*"]`.
   - `apiHosts` mặc định: `["api.writebuddy.io.vn"]` (cấu hình thêm qua `API_HOSTS`).
   - `corsAllowOrigins` mặc định: `["https://writebuddy.io.vn", "https://app.writebuddy.vn"]` (cấu hình qua `CORS_ALLOW_ORIGINS`).
   - Thứ tự ưu tiên: `Defaults` ← `env` ← `MAINTENANCE_KV.get("maintenance_config")` (bọc `try/catch`, validate từng trường, **tuyệt đối không cho KV ghi đè `BYPASS_SECRET`**).
   - Export `normalizePath`, `matchesLoginPaths` (percent-decode 1 lần, collapse `//`, lowercase, bỏ trailing slash, ranh giới `/` cho wildcard `/*`), `computeRetryAfter` (clamp `[60, 86400]`, fallback `300`).
3. **`deploy/maintenance/src/security.js` (`< 100` LOC):**
   - `escapeHtml` (escape `& < > " ' \``), `serializeJsonForScript` (escape `< > & U+2028 U+2029`), `sanitizeExternalUrl` (chỉ `https:`/`http:`), `generateCspNonce` (128-bit CSPRNG base64url).
   - `timingSafeEqualString(a, b)`: guard cứng `b.trim().length > 0` (secret rỗng không bao giờ khớp) + băm SHA-256 cố định 32 byte + vòng lặp XOR 32 lần.
   - `deriveBypassCookieToken(secret)`: hex SHA-256 của `"wb-maintenance-bypass-v1:" + secret` (không lưu raw secret trong cookie).
   - `parseCookieHeader` & `sanitizeSameOriginLocation` (chặn open redirect `//evil.com`).
4. **`deploy/maintenance/src/template-styles.js` (`< 170` LOC) & `template-client-script.js` (`< 150` LOC) & `template.js` (`< 140` LOC):**
   - Nguồn sự thật duy nhất `renderMaintenanceHtml(config, { nonce = null })` (pure, deterministic):
     - Dùng đúng biểu tượng SVG thương hiệu WriteBuddy (`<rect width="32" height="32" rx="7" fill="#6366F1" />` + đường nét chữ `W` trắng), bảng màu indigo `#6366F1`/`#4F46E5` + dark mode WCAG AA, system font stack (0 external URL).
     - `supportEmail` mặc định `""` → ẩn khối support bằng class `.is-hidden` và căn giữa footer.
     - Tuân thủ CSP nghiêm ngặt: **0 thuộc tính `style="..."`**, **0 inline handler `on*=`**, toàn bộ trạng thái điều khiển qua `data-*` và CSS class; `<style>` & `<script>` gắn `nonce="..."` khi chạy trên Worker, bỏ thuộc tính `nonce` khi build tĩnh (`nonce: null`).
     - Script client dùng key `localStorage` `'locale'` (đồng nhất với `apps/web`), kiểm tra `location.protocol === 'file:'` an toàn, gọi `GET /_maintenance/status` với timeout 5s `AbortController`.
5. **`deploy/maintenance/src/worker.js` (`< 180` LOC):**
   - `GET`/`HEAD /_maintenance/status` → luôn trả `200` JSON 5 trường `{ maintenance, estimatedEndTime, step, totalSteps, serverTime }` + `Cache-Control: no-store...`.
   - Khi `!config.maintenanceMode` → pass-through `fetch(request)`.
   - Ops bypass (4 lớp theo thứ tự):
     1. `?maintenance_bypass=<secret>` hợp lệ → `302` same-origin đã xóa query param + `Set-Cookie: wb_maintenance_bypass=<derivedToken>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600` + `Referrer-Policy: no-referrer` + `Cache-Control: no-store...`. Sai secret → trả thẳng `503` (không redirect).
     2. Cookie `wb_maintenance_bypass`.
     3. Header `X-Maintenance-Bypass`.
     4. IP Allowlist qua **duy nhất** `CF-Connecting-IP` (tuyệt đối bỏ qua `X-Forwarded-For`).
   - Scope check (`all` vs `login`).
   - CORS preflight `OPTIONS` với `Origin` thuộc `corsAllowOrigins` → `204` + `Access-Control-Allow-Origin: <Origin>`, `Access-Control-Allow-Credentials: true`, `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Authorization, X-Maintenance-Bypass, ngrok-skip-browser-warning`, `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`, `Vary: Origin`, `Cache-Control: no-store`.
   - Content Negotiation: trả `503` **JSON** nếu hostname thuộc `apiHosts` (như `api.writebuddy.io.vn`), HOẶC method khác `GET`/`HEAD`, HOẶC path `/api` | `/api/*`, HOẶC `X-Requested-With: XMLHttpRequest`, HOẶC `Sec-Fetch-Dest: empty` (`cors`/`same-origin`), HOẶC `Accept` ưu tiên `application/json`/`+json`. Ngược lại trả `503` **HTML** kèm CSP per-request nonce.
   - **Headers bắt buộc trên MỌI phản hồi `503`:**
     - `X-WriteBuddy-Maintenance: 1`
     - `Retry-After: <60..86400 hoặc 300>`
     - `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`
     - `X-Robots-Tag: noindex, nofollow`, `Vary: Accept, Origin`
     - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`
     - Nếu `Origin` thuộc `corsAllowOrigins`: `Access-Control-Allow-Origin: <Origin>`, `Access-Control-Allow-Credentials: true`, **`Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`**.
   - **Contract JSON `503` (khớp 100% với `apps/web` `detectMaintenanceResponse`):**
     ```json
     {
       "maintenance": true,
       "status": "maintenance",
       "code": "SERVICE_UNAVAILABLE",
       "message": "Hệ thống WriteBuddy đang nâng cấp hạ tầng sang Cloudflare để cải thiện tốc độ và độ ổn định. Toàn bộ bài viết và dữ liệu của bạn vẫn an toàn. Vui lòng thử lại sau ít phút.",
       "messageEn": "WriteBuddy is migrating infrastructure to Cloudflare for better speed and reliability. Your essays and data remain completely safe. Please try again in a few minutes.",
       "estimatedEndTime": null,
       "retryAfter": 300,
       "step": 2,
       "totalSteps": 4
     }
     ```
6. **`deploy/maintenance/scripts/build-html.mjs` (`< 70` LOC) & `deploy/maintenance/public/maintenance.html`:**
   - Sinh `public/maintenance.html` bắt đầu bằng `<!DOCTYPE html>` ở byte 0 (comment generated đặt sau DOCTYPE), hỗ trợ `--check` so sánh byte-for-byte (lệch → `exit(1)`).
7. **`deploy/maintenance/wrangler.toml`:**
   - Cấu hình `name = "writebuddy-maintenance"`, `main = "src/worker.js"`, `compatibility_date = "2026-05-05"`, `[vars]` mặc định an toàn (`MAINTENANCE_MODE = "false"`, `SUPPORT_EMAIL = ""`, `API_HOSTS = "api.writebuddy.io.vn"`, `CORS_ALLOW_ORIGINS = "https://writebuddy.io.vn,https://app.writebuddy.vn"`), comment sẵn mẫu `routes` và `[[kv_namespaces]]`.
8. **`deploy/maintenance/Caddyfile.maintenance.example` (`< 120` LOC):**
   - Khớp chính xác reverse proxy **Caddy v2** thực tế trên VPS `116.118.9.81` cho `api.writebuddy.io.vn` → `127.0.0.1:9001`:
     - Bật/tắt tức thời bằng file cờ `/var/www/maintenance/maintenance.flag` (`root * /var/www/maintenance` + matcher `file maintenance.flag`, kèm `not remote_ip` cho IP Ops bypass).
     - `handle /_maintenance/status`: trả `200` JSON + `Cache-Control: no-store...`.
     - Xử lý CORS preflight `OPTIONS` cho `https://writebuddy.io.vn` và `https://app.writebuddy.vn` (`204` + `Access-Control-Allow-Credentials: true` + `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`).
     - Nhánh API bảo trì: trả HTTP `503` JSON (`{"maintenance":true,"status":"maintenance","code":"SERVICE_UNAVAILABLE",...}`) + `X-WriteBuddy-Maintenance: 1` + `Retry-After: 300` + anti-cache headers + CORS headers (kích hoạt tự động `<MaintenanceGate>` ở `apps/web` mà không cần redeploy frontend!).
     - Kèm block mẫu tùy chọn cho browser/web fallback phục vụ `503` HTML từ `/var/www/maintenance/maintenance.html` (`rewrite * /maintenance.html` + `file_server { status 503 }`).

---

## 5. Phân tích Failure Modes, Edge Cases & Kế hoạch Migration / Rollback

### 5.1. Ma trận Failure Modes

| ID | Failure Mode | Tác động | Nguyên nhân gốc | Biện pháp phòng ngừa trong thiết kế | Kiểm chứng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FM-01** | Lỗi `503` nghiệp vụ (sinh bài mẫu Task 2 / visual Task 1) kích hoạt nhầm trang bảo trì | **Nghiêm trọng** | Kiểm tra bừa `res.status === 503` trong `authFetch` | `detectMaintenanceResponse()` chỉ kích hoạt khi `res.status === 503` **VÀ** (`X-WriteBuddy-Maintenance === '1'` HOẶC `res.clone().json().maintenance === true`). | `WEB-06`, `WEB-07` |
| **FM-02** | Trình duyệt chặn đọc header `X-WriteBuddy-Maintenance` khi gọi cross-origin tới `api.writebuddy.io.vn` | **Cao** | Thiếu `Access-Control-Expose-Headers` trên Worker/Caddy | Worker và Caddy luôn gửi `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After` + `Access-Control-Allow-Credentials: true`; client dự phòng đọc thêm `maintenance: true` trong JSON body. | `WEB-08`, `EDGE-12` |
| **FM-03** | Đọc JSON kiểm tra bảo trì trong `authFetch` làm hỏng body stream của caller | **Cao** | Gọi `res.json()` trực tiếp thay vì `res.clone().json()` | Luôn dùng `res.clone().json().catch(() => null)` khi `res.status === 503`. | `WEB-06`, `WEB-08` |
| **FM-04** | User trên mobile (`320px`) bị `<ProductDeviceGuard>` che mất trang bảo trì | **Trung bình** | Đặt `<MaintenanceGate>` bên trong `<ProductDeviceGuard>` | Đặt `<MaintenanceGate>` ở lớp **ngoài cùng** trong `_app.tsx` và `_fullscreen.tsx` (trên `AuthTokenProvider` & `ProductDeviceGuard`), vẫn giữ nguyên `test/product-device-guard.test.ts`. | `WEB-12` |
| **FM-05** | User đang đăng nhập mở `/` bị redirect loop hoặc bắn loạt API lỗi trước khi hiện trang bảo trì | **Cao** | `index.tsx` gọi `navigate('/questions')` hoặc route con mount `useQuery` | `<MaintenanceGate>` short-circuit trước khi mount `children`; `index.tsx` bọc nhánh `isSignedIn` bằng `<MaintenanceGate>` để hiển thị trực tiếp `<MaintenancePage />` tại `/`. | `WEB-11`, `WEB-12` |
| **FM-06** | `routeTree.gen.ts` chưa cập nhật sau khi thêm `routes/maintenance.tsx` gây lỗi TypeScript | **Trung bình** | Chạy `typecheck` trước khi TanStack Router plugin regenerate | Quy trình bắt buộc chạy `pnpm --filter @writebuddy/web build` trước `typecheck`. | Lệnh mục 6.1 |
| **FM-07** | Hiển thị email hỗ trợ giả (`support@writebuddy.vn`) không tồn tại | **Trung bình** | Copy default từ bản mẫu cũ | Mặc định `""` ở cả `maintenance-config.ts`, `deploy/maintenance/src/config.js`, `wrangler.toml`; UI ẩn hoàn toàn khối support khi trống. | `WEB-01`, `WEB-10`, `EDGE-17` |
| **FM-08** | Bypass key/secret rỗng khớp nhầm hoặc lộ secret qua URL/cookie/Referer | **Nghiêm trọng** | Thiếu guard độ dài > 0; giữ query param trên URL; lưu raw secret | Guard `key.trim().length > 0`; `apps/web` xóa param bằng `history.replaceState`; Worker redirect `302` same-origin (chặn `//evil.com`), set cookie SHA-256 `HttpOnly; Secure; SameSite=Lax`, `Referrer-Policy: no-referrer`, so sánh constant-time SHA-256; IP chỉ đọc `CF-Connecting-IP`. | `WEB-04`, `WEB-05`, `EDGE-13..16` |
| **FM-09** | Đồng hồ đếm ngược hiện số âm hoặc `NaN` khi bảo trì quá giờ | **Trung bình** | `endTime - now < 0` hoặc `endTime` sai định dạng | `computeMaintenanceEta()` và script tĩnh clamp `<= 0` sang trạng thái `overrun`, rỗng/lỗi sang `no-eta`; server `Retry-After` fallback `300`. | `WEB-02`, `WEB-03`, `EDGE-09` |
| **FM-10** | `/health` trả `200` khi MongoDB đang ngắt kết nối (`mongo: 'disconnected'`) khiến UI báo "Đã khôi phục" sớm | **Cao** | Chỉ kiểm tra `res.ok` mà bỏ qua trường `mongo` | `checkMaintenanceRecovery()` yêu cầu `res.ok && body.ok === true && body.mongo === 'connected'` và không còn cờ bảo trì. | `WEB-09` |
| **FM-11** | Cloudflare Edge / trình duyệt cache nhầm phản hồi `503` sau khi mở lại dịch vụ | **Cao** | Thiếu header chống cache | Mọi phản hồi `503`, `302`, `/_maintenance/status` trên Worker & Caddy đều gắn `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Robots-Tag: noindex, nofollow`. | `EDGE-08` |
| **FM-12** | Lỗi `MAINTENANCE_KV` (JSON hỏng/timeout) gây HTTP `500`, hoặc XSS/CSP violation trong static HTML | **Nghiêm trọng** | Parse KV không `try/catch`; nội suy trực tiếp vào HTML/script | Bọc KV bằng `try/catch` + validate từng trường; `escapeHtml` + `serializeJsonForScript` + `sanitizeExternalUrl`; CSP per-request nonce; `npm run check:sync` + static HTML audit. | `EDGE-02..04`, `EDGE-17..19` |
| **FM-13** | `apps/web/src/i18n/index.ts` đọc `localStorage` ở top-level gây lỗi khi import trong Node unit test | **Thấp** | Node test runner không có `window.localStorage` | Unit test UI trong `apps/web/test/` tạo instance `i18next.createInstance()` độc lập với file JSON locale (giống `test/result-actions-section.test.tsx`). | `WEB-10` |

### 5.2. Lộ trình Migration Cutover & Rollback (VPS Caddy → Cloudflare)

1. **Chuẩn bị trước bảo trì (T-24h, không downtime):**
   - Deploy `apps/web` lên Cloudflare Workers Static Assets với `VITE_MAINTENANCE_MODE=false` (kiểm tra `/maintenance` preview hoạt động sạch, kiểm tra luồng đăng nhập & Task 2 sample-essay không ảnh hưởng).
   - Cài sẵn `deploy/maintenance/public/maintenance.html` vào `/var/www/maintenance/maintenance.html` và nạp block Caddy từ `Caddyfile.maintenance.example` (`caddy validate` + `systemctl reload caddy`) khi **chưa tạo** file cờ `/var/www/maintenance/maintenance.flag`.
   - Deploy Cloudflare Worker `deploy/maintenance` (`MAINTENANCE_MODE = "false"`), cài `wrangler secret put BYPASS_SECRET` và cấu hình `BYPASS_IPS`.
2. **Bật bảo trì nhanh không cần redeploy frontend (T-0):**
   - **Tầng API VPS:** `sudo touch /var/www/maintenance/maintenance.flag` → `api.writebuddy.io.vn` lập tức trả `503` + `X-WriteBuddy-Maintenance: 1` + `{"maintenance":true}` → mọi phiên `apps/web` đang mở tự chuyển sang `<MaintenancePage />`.
   - **Tầng Edge (khóa đăng nhập & toàn bộ traffic trong lúc cutover):** Bật `maintenanceMode: true` (`scope: "login"` trước T-15m, rồi `scope: "all"` lúc T-0) trên Cloudflare KV/Worker, cập nhật `step` (`1 → 2 → 3 → 4`) và `estimatedEndTime`. *(Hoặc bật `VITE_MAINTENANCE_MODE=true` nếu muốn khóa cứng tại tầng static assets).*
3. **Xác minh bằng Ops Bypass & Mở lại dịch vụ (Go-Live):**
   - Ops dùng `X-Maintenance-Bypass: <secret>` (API/Worker) và `?maintenance_bypass=<key>` (Web) để kiểm tra `/health` (`ok: true`, `mongo: 'connected'`) và luồng đăng nhập/chấm bài trên hạ tầng mới.
   - Tắt bảo trì: xóa `/var/www/maintenance/maintenance.flag` (nếu còn dùng VPS) và đặt `maintenanceMode: false` trên Worker/KV (và redeploy `apps/web` với `VITE_MAINTENANCE_MODE=false` nếu đã bật env).
4. **Rollback tức thời:**
   - **Rollback mã nguồn:** Các module bảo trì tách biệt hoàn toàn; chỉ cần gỡ wrapper `<MaintenanceGate>` ở routes và `detectMaintenanceResponse` trong `authFetch` (hoặc `git revert` commit) mà không tác động DB hay API.
   - **Rollback vận hành:** Đặt `maintenanceMode: false` trên KV/Worker (hoặc gỡ Worker Route trên Cloudflare Dashboard) + xóa `/var/www/maintenance/maintenance.flag` trên VPS. Nếu cần quay lại VPS cũ, giữ `maintenanceMode: true` trong lúc trỏ lại DNS/origin, smoke-test VPS qua bypass rồi mới tắt bảo trì.

---

## 6. Ma trận kiểm thử (Test Matrix) & Lệnh xác minh bắt buộc

### 6.1. Lệnh xác minh bắt buộc (`Fullstack Dev` & `Tester`)

Chạy tuần tự từ `/data/projects/Ieltswritingaigrader`:

```bash
# 1. Build web trước để TanStack Router regenerate apps/web/src/routeTree.gen.ts
pnpm --filter @writebuddy/web build

# 2. Kiểm tra kiểu TypeScript cho apps/web
pnpm --filter @writebuddy/web typecheck

# 3. Chạy toàn bộ unit test của apps/web (bao gồm test cũ + maintenance-*.test.ts(x))
pnpm --filter @writebuddy/web test

# 4. Xác minh gói Edge / Cutover Kit (template sync + toàn bộ worker/template tests)
cd deploy/maintenance && npm run verify

# 5. Static HTML audit trên deploy/maintenance/public/maintenance.html (0 external URL, 0 inline style=/on*=)
node -e '
const fs = require("node:fs");
const html = fs.readFileSync("public/maintenance.html", "utf8");
const markupOnly = html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
const forbiddenAll = [
  /<script[^>]+src=/i,
  /<link[^>]+rel=["\x27]?stylesheet/i,
  /https?:\/\/[^\s"'\''<>]+/i,
  /@import\s+url\(/i
];
const forbiddenMarkup = [
  /\bon[a-z]+\s*=/i,
  /\bstyle\s*=\s*["\x27]/i
];
// Cho phép duy nhất XML namespace SVG tiêu chuẩn (http://www.w3.org/2000/svg)
const htmlNoXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");
const hits = [
  ...forbiddenAll.filter((re) => re.test(htmlNoXmlns)),
  ...forbiddenMarkup.filter((re) => re.test(markupOnly))
];
if (hits.length) { console.error("Forbidden patterns found:", hits); process.exit(1); }
if (!html.startsWith("<!DOCTYPE html>")) { console.error("Must start with <!DOCTYPE html>"); process.exit(1); }
if (Buffer.byteLength(html, "utf8") > 60 * 1024) { console.error("HTML exceeds 60KB budget"); process.exit(1); }
console.log("Static HTML audit PASSED (" + Buffer.byteLength(html, "utf8") + " bytes)");
'

# 6. Xác nhận giới hạn mô-đun hóa < 200 LOC cho mọi file nguồn mới
cd /data/projects/Ieltswritingaigrader
wc -l \
  apps/web/src/app/maintenance-*.ts \
  apps/web/src/app/components/maintenance-*.tsx \
  apps/web/src/routes/maintenance.tsx \
  deploy/maintenance/src/*.js \
  deploy/maintenance/scripts/build-html.mjs
```

### 6.2. Ma trận Test Case — Part A (`apps/web/test/maintenance-*.test.ts(x)`)

| ID | File test | Kịch bản kiểm thử | Kết quả kỳ vọng |
| :--- | :--- | :--- | :--- |
| **WEB-01** | `maintenance-config.test.ts` | `parseMaintenanceEnv({})` (mặc định) và đầu vào sai định dạng (`step=99`, `endTime="bad"`, `supportEmail="bad"`, `supportUrl="javascript:alert(1)"`) | `enabled=false`, `step=2` (hoặc clamp `1..4`), `endTimeIso=null`, `supportEmail=""` (không có email giả), `supportUrl=""`. |
| **WEB-02** | `maintenance-config.test.ts` | `computeMaintenanceEta()` với mốc còn 1h05m09s và mốc còn 105h | Trả `mode='countdown'`, `hours='01'/'105'`, `minutes='05'`, `seconds='09'`. |
| **WEB-03** | `maintenance-config.test.ts` | `computeMaintenanceEta()` với `null`, chuỗi rỗng, chuỗi lỗi, và mốc đã quá hạn `-60s` | Trả `mode='no-eta'` hoặc `mode='overrun'`, **không bao giờ** âm hoặc `NaN`. |
| **WEB-04** | `maintenance-config.test.ts` | `resolveMaintenanceBypass()` khi `bypassKey=""` hoặc `"   "` | Luôn trả `false` kể cả khi URL có `?maintenance_bypass=` hay `sessionStorage` rỗng. |
| **WEB-05** | `maintenance-config.test.ts` | `resolveMaintenanceBypass()` với `?maintenance_bypass=secret-123` → rồi `?maintenance_bypass=clear` | Lưu `sessionStorage`, gọi `history.replaceState` xóa query param (giữ nguyên param khác), trả `true`; `clear` xóa storage + strip param + trả `false`. |
| **WEB-06** | `maintenance-api-detection.test.ts` | **API 503 Guard (Critical):** `Response` `503` dạng lỗi Task 2 sample-essay `{ statusCode: 503, message: "Sample essay generation failed" }` không có header bảo trì | `detectMaintenanceResponse()` trả `null`; `useMaintenanceStore.getState().runtimeActive` vẫn `false`; body gốc của `Response` vẫn đọc được nguyên vẹn. |
| **WEB-07** | `maintenance-api-detection.test.ts` | `Response` status `200`, `401`, `500`, `502` và `503` HTML không có header | `detectMaintenanceResponse()` trả `null`, không throw. |
| **WEB-08** | `maintenance-api-detection.test.ts` | `Response` `503` có (a) header `X-WriteBuddy-Maintenance: 1`; (b) không có header nhưng JSON có `{ maintenance: true, step: 3, estimatedEndTime }` | Cả (a) và (b) trả payload hợp lệ và kích hoạt `useMaintenanceStore` với đúng metadata; `clearRuntimeMaintenance()` reset về `false`. |
| **WEB-09** | `maintenance-api-detection.test.ts` | `checkMaintenanceRecovery()` với 4 trường hợp: (a) `200 { ok: true, mongo: "connected" }`; (b) `200 { ok: true, mongo: "disconnected" }`; (c) `503 { maintenance: true }`; (d) fetch throw/timeout | Lần lượt trả `restored`, `still_maintenance`, `still_maintenance`, `network_error`. |
| **WEB-10** | `maintenance-ui.test.tsx` | SSR `<MaintenancePage />` với `vi` và `en`, có và không có `supportEmail`/`supportUrl`, các chế độ ETA `countdown`/`no-eta`/`overrun` | Render `<WriteBuddyLogo />`, hero SVG `viewBox="0 0 360 128"`, 4 bước stepper, `HTTP 503`; ẩn khối support khi trống, hiện link/mailto khi cấu hình. |
| **WEB-11** | `maintenance-ui.test.tsx` | SSR `<MaintenanceGate>` khi bật/tắt/bypass | Ẩn hoàn toàn `children` và render `<MaintenancePage />` khi bảo trì bật; render `children` khi tắt hoặc có bypass. |
| **WEB-12** | `maintenance-ui.test.tsx` | Static route wiring check trên source files `apps/web/src/routes/` | Xác nhận `<MaintenanceGate>` có mặt ở `_auth.tsx`, `_app.tsx`, `_fullscreen.tsx`, `onboarding.tsx`, `admin.tsx`, `shared.$shareToken.tsx`, `index.tsx`; không bọc `terms.tsx`, `privacy.tsx`; tồn tại `routes/maintenance.tsx`; và `test/product-device-guard.test.ts` vẫn pass. |

### 6.3. Ma trận Test Case — Part B (`deploy/maintenance/tests/*.test.mjs`)

| ID | Nhóm | Kịch bản kiểm thử | Kết quả kỳ vọng |
| :--- | :--- | :--- | :--- |
| **EDGE-01** | Pass-through | `MAINTENANCE_MODE="false"` (không có KV) | Gọi origin `fetch(request)`, trả nguyên trạng phản hồi origin. |
| **EDGE-02** | KV Overlay | `MAINTENANCE_MODE="false"` ở env, KV có `{"maintenanceMode":true,"step":3}` | KV ghi đè thành công → trả `503` với `step: 3`. |
| **EDGE-03** | KV Resilience | KV chứa JSON hỏng `"{bad"` hoặc `KV.get()` ném lỗi / `undefined` | Không bao giờ crash `500`; fallback an toàn về `env` + defaults. |
| **EDGE-04** | KV Security | KV chứa `"bypassSecret": "hacked"` | Bị bỏ qua hoàn toàn; không thể bypass bằng `"hacked"`. |
| **EDGE-05** | Scope `all` / `login` | `MAINTENANCE_SCOPE="login"` với `/sign-in`, `/sign-up`, `/sso-callback`, `/%73ign-in`, `/auth/callback` vs `/questions`, `/authorize`, `/sign-in-guide` | Các đường dẫn auth khớp trả `503`; các đường dẫn khác và ranh giới giả pass-through origin. |
| **EDGE-06** | Status API | `GET`/`HEAD /_maintenance/status` khi bảo trì bật & tắt | Luôn trả `200`, `Cache-Control: no-store...`, đúng 5 khóa `{ maintenance, estimatedEndTime, step, totalSteps, serverTime }`, không rò rỉ secret/IP. |
| **EDGE-07** | Content Negotiation | (a) Host `api.writebuddy.io.vn` `GET /health`; (b) `POST /sign-in`; (c) `GET /api/auth/session`; (d) `GET /sign-in` `Accept: text/html`; (e) `HEAD /sign-in` | (a),(b),(c) trả `503` JSON có `"maintenance": true`; (d) trả `503` HTML kèm CSP nonce khớp `<style>`/`<script>`; (e) `503` body rỗng. |
| **EDGE-08** | Headers & Anti-Cache | Mọi phản hồi `503` HTML & JSON | Có `X-WriteBuddy-Maintenance: 1`, `Retry-After`, `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Vary: Accept, Origin`. |
| **EDGE-09** | Retry-After | `ESTIMATED_END_TIME` còn 900s / 10s / 200000s / -60s / rỗng | Lần lượt trả `900` (±1), `60`, `86400`, `300`, `300`. |
| **EDGE-10** | CORS Preflight | `OPTIONS` với `Origin: https://writebuddy.io.vn` vs `Origin: https://evil.example` | Origin hợp lệ trả `204` + `Access-Control-Allow-Origin` + `Access-Control-Allow-Credentials: true` + `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`; origin lạ không có header CORS. |
| **EDGE-11** | CORS on 503 JSON | `GET https://api.writebuddy.io.vn/quota` với `Origin: https://app.writebuddy.vn` | Trả `503` JSON kèm `Access-Control-Allow-Origin: https://app.writebuddy.vn`, `Access-Control-Allow-Credentials: true`, `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`. |
| **EDGE-12** | Bypass Guard | `BYPASS_SECRET=""` hoặc `"   "` | Query, cookie, header rỗng đều bị chặn `503`. |
| **EDGE-13** | Bypass Query & Cookie | `?maintenance_bypass=<valid>&next=/questions` → gửi lại cookie nhận được | Trả `302` `Location: /sign-in?next=/questions` (đã xóa secret), `Set-Cookie: wb_maintenance_bypass=<sha256-hex>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600` (không chứa raw secret), `Referrer-Policy: no-referrer`; request kèm cookie pass-through origin. |
| **EDGE-14** | Bypass Fail & Open Redirect | `?maintenance_bypass=wrong` và `//evil.com/sign-in?maintenance_bypass=<valid>` | Secret sai trả thẳng `503` (không redirect); `//evil.com` bị chuẩn hóa same-origin an toàn. |
| **EDGE-15** | Bypass Header & IP | `X-Maintenance-Bypass: <valid>`, `CF-Connecting-IP` hợp lệ, và giả mạo `X-Forwarded-For` | Header/CF-IP hợp lệ pass-through; chỉ có `X-Forwarded-For` bị chặn `503`. |
| **EDGE-16** | XSS & URL Sanitization | `APP_NAME='<script>alert(1)</script>'`, `MESSAGE_VI='</script><img onerror=1>'`, `STATUS_URL='javascript:alert(1)'` | Escape toàn bộ HTML & JSON script tag; loại bỏ hoàn toàn `javascript:`. |
| **EDGE-17** | Default Branding & No Fake Email | Render `DEFAULT_TEMPLATE_CONFIG` | Có logo SVG `#6366F1` + chữ `W` WriteBuddy; không chứa `support@writebuddy.vn` hay email giả; khối support ẩn `.is-hidden`. |
| **EDGE-18** | Template Sync & Static Audit | `npm run check:sync` + script audit mục 6.1 | Khớp byte-for-byte với `public/maintenance.html`; 0 external URL, 0 inline `style=`/`on*=`, `< 60 KB`. |
| **EDGE-19** | Caddyfile Audit | Kiểm tra tĩnh `deploy/maintenance/Caddyfile.maintenance.example` | Có `api.writebuddy.io.vn`, `maintenance.flag`, `X-WriteBuddy-Maintenance`, `Access-Control-Expose-Headers`, `Cache-Control` `no-store`, `503` JSON `"maintenance":true`, `/_maintenance/status`. *(Xác minh live bằng `caddy validate` trên VPS ở pha Ops).* |

---

## 7. Tiêu chí nghiệm thu (Definition of Done)

1. **Phase 1 (`Fullstack Dev`):** Toàn bộ file trong Part A và Part B được tạo/cập nhật đúng phạm vi sở hữu, mọi file code mới `< 200` LOC, 0 gói npm mới, và toàn bộ 6 bước xác minh mục 6.1 đều thoát mã `0` (`build`, `typecheck`, `web test`, `deploy/maintenance verify`, static HTML audit, LOC check).
2. **Phase 2A (`Tester`):** Chạy độc lập đầy đủ lệnh mục 6.1, xác nhận 100% test case `WEB-01..12` & `EDGE-01..19` đạt, lưu báo cáo tại `plans/261218-0738-maintenance-mode-page/reports/qa-report.md`.
3. **Phase 2B (`Code Reviewer`):** Rà soát bảo mật và kiến trúc (API 503 guard chống false-positive Task 2, CORS `Access-Control-Expose-Headers`, XSS/CSP, constant-time SHA-256, open redirect, Caddy syntax, `< 200` LOC), lưu báo cáo tại `plans/261218-0738-maintenance-mode-page/reports/code-review-report.md`.
4. **Phase 2C (`Docs Manager`):** Hoàn thiện `deploy/maintenance/README.md` và `docs/cloudflare-migration-maintenance-runbook.md` khớp chính xác tên biến, header, Caddy VPS `116.118.9.81` và quy trình cutover/rollback.
