---
title: "Kế hoạch triển khai Trang Bảo Trì (VPS → Cloudflare Migration)"
description: "Kiến trúc, phân quyền file, schema cấu hình, API contract, phân tích failure modes và ma trận kiểm thử cho gói drop-in maintenance-page chạy trên Cloudflare Worker & Nginx fallback."
status: pending
priority: P1
effort: 5h
branch: standalone
project_root: /data/projects/writebuddy-maintenance-page
tags: [cloudflare-worker, maintenance-page, nginx, migration, security, zero-deps]
created: 2026-12-18
---

# Kế hoạch triển khai: Trang Bảo Trì Migrate VPS → Cloudflare

- **Thư mục gốc dự án (Project Root):** `/data/projects/writebuddy-maintenance-page`
- **Thư mục mã nguồn deliverable:** `/data/projects/writebuddy-maintenance-page/maintenance-page/`
- **Thư mục kế hoạch:** `/data/projects/writebuddy-maintenance-page/plans/`
- **Thư mục báo cáo kiểm thử & review:** `/data/projects/writebuddy-maintenance-page/plans/reports/`

---

## 1. Tóm tắt kiến trúc & Giá trị mặc định đã chốt

Gói `/data/projects/writebuddy-maintenance-page/maintenance-page/` là một deliverable **độc lập, drop-in, zero runtime dependencies**, phục vụ đồng thời hai lớp phòng thủ trong quá trình chuyển đổi hạ tầng ứng dụng từ on-premise VPS sang Cloudflare:

1. **Cloudflare Worker (Lớp chính tại Edge):** Chặn lưu lượng theo phạm vi (`all` hoặc chỉ `login`), trả HTTP `503 Service Unavailable` đúng chuẩn (HTML cho trình duyệt, JSON cho API/SPA), hỗ trợ bypass an toàn cho đội Ops/Admin, cung cấp endpoint `GET /_maintenance/status` cho cơ chế polling sạch trên trình duyệt, và cho phép cập nhật cấu hình động qua Cloudflare KV mà không cần redeploy.
2. **Static Self-Contained HTML + Nginx Fallback (Lớp dự phòng trên VPS / Cloudflare Pages / Preview offline):** File `public/maintenance.html` tự chứa 100% HTML + CSS + inline SVG + JS (0 request CDN/font/script ngoài), được sinh xác định (deterministic) từ nguồn duy nhất `src/template.js`.

**Các giá trị mặc định hợp lý được áp dụng:**
- **Thương hiệu mặc định:** `WriteBuddy` (cấu hình động qua biến môi trường hoặc KV).
- **Ngôn ngữ mặc định:** Tiếng Việt (`vi`), hỗ trợ chuyển đổi trực tiếp `VI | EN` trên UI.
- **Phạm vi mặc định:** `MAINTENANCE_SCOPE = "all"` (phù hợp giai đoạn cutover toàn hệ thống; chuyển sang `"login"` khi chỉ cần khóa đăng nhập/xác thực trước cutover).
- **Runtime & Test:** ES Module chuẩn Web Standard (tương thích Cloudflare Workers và Node.js >= 20; môi trường hiện tại đã xác minh Node `v24.24.0`), kiểm thử bằng `node --test` tích hợp sẵn, **0 gói npm runtime**.
- **Giao diện & Hợp đồng thiết kế:** Spec hình ảnh, bảng màu, typography hệ thống, bố cục và copy chi tiết do `UI/UX Designer (WriteBuddy)` sở hữu trong `/data/projects/writebuddy-maintenance-page/plans/design-spec.md`. Pha triển khai của `Fullstack Dev` phải tích hợp giao diện từ `plans/design-spec.md` đồng thời tuân thủ chặt các ràng buộc kỹ thuật (CSP per-request nonce, không inline `style=`/`onclick=`, không CDN ngoài, XSS escaping, các hook DOM cho i18n/countdown/status poll) trong tài liệu này.

---

## 2. Cấu trúc Deliverable & Phân quyền sở hữu file (Disjoint File Ownership)

### 2.1. Cây thư mục mục tiêu

```text
/data/projects/writebuddy-maintenance-page/
├── plans/
│   ├── maintenance-page-plan.md            # Kế hoạch kiến trúc & kiểm thử (Planner)
│   ├── design-spec.md                      # Đặc tả UI/UX, token CSS, copy VI/EN, SVG (UI/UX Designer)
│   └── reports/
│       ├── qa-report.md                    # Báo cáo kết quả kiểm thử (Tester)
│       └── code-review-report.md           # Báo cáo rà soát bảo mật & chất lượng mã (Code Reviewer)
└── maintenance-page/
    ├── package.json                        # Scripts build/check/test (zero dependencies)
    ├── wrangler.toml                       # Cấu hình Cloudflare Worker (vars, routes mẫu, optional KV)
    ├── scripts/
    │   └── build-html.mjs                  # Sinh public/maintenance.html từ src/template.js + chế độ --check
    ├── src/
    │   ├── template.js                     # Single-source HTML renderer + XSS escaping + safe JSON embed
    │   └── worker.js                       # Cloudflare Worker ES Module (routing, KV, bypass, CORS, 503)
    ├── public/
    │   └── maintenance.html                # ARTIFACT ĐƯỢC SINH TỰ ĐỘNG (không sửa tay)
    ├── nginx/
    │   └── maintenance.conf.example        # Mẫu cấu hình Nginx VPS trả 503 (HTML + JSON + status)
    ├── tests/
    │   └── worker.test.mjs                 # Bộ test tự động bằng node:test & node:assert/strict
    ├── README.md                           # Hướng dẫn cài đặt, cấu hình, phát triển & preview
    └── MIGRATION-RUNBOOK.md                # Quy trình cutover VPS → Cloudflare, kiểm tra & rollback
```

### 2.2. Ma trận phân quyền sở hữu file theo pha

Không có hai tác vụ song song nào được phép ghi vào cùng một file (mọi đường dẫn dưới đây tính từ `/data/projects/writebuddy-maintenance-page/`):

| Pha | Phụ thuộc | Vai trò sở hữu | Danh sách file được phép tạo/ghi | Ghi chú biên giới |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0A** (song song) | Không | `Planner (WriteBuddy)` | `plans/maintenance-page-plan.md` | Chỉ lập kế hoạch; không viết code, không chạm `plans/design-spec.md`. |
| **Phase 0B** (song song) | Không | `UI/UX Designer (WriteBuddy)` | `plans/design-spec.md` | Chỉ đặc tả UI/UX, token CSS, copy VI/EN, inline SVG. |
| **Phase 1** | Phase 0A + 0B | `Fullstack Dev (WriteBuddy)` | `maintenance-page/package.json`<br>`maintenance-page/src/template.js`<br>`maintenance-page/src/worker.js`<br>`maintenance-page/scripts/build-html.mjs`<br>`maintenance-page/public/maintenance.html` *(sinh qua script)*<br>`maintenance-page/wrangler.toml`<br>`maintenance-page/nginx/maintenance.conf.example`<br>`maintenance-page/tests/worker.test.mjs` | Không chạm `plans/*`, `maintenance-page/README.md`, `maintenance-page/MIGRATION-RUNBOOK.md`. |
| **Phase 2A** (song song) | Phase 1 | `Docs Manager (WriteBuddy)` | `maintenance-page/README.md`<br>`maintenance-page/MIGRATION-RUNBOOK.md` | Không chỉnh sửa code trong `src/`, `scripts/`, `public/`, `tests/`. |
| **Phase 2B** (song song) | Phase 1 | `Tester (WriteBuddy)` | `plans/reports/qa-report.md` *(chỉ ghi báo cáo; read-only với `maintenance-page/`)* | Chạy ma trận test mục 6; nếu lỗi thì trả về `Fullstack Dev`. |
| **Phase 2C** (song song) | Phase 1 | `Code Reviewer (WriteBuddy)` | `plans/reports/code-review-report.md` *(chỉ ghi báo cáo; read-only với `maintenance-page/`)* | Rà soát XSS, constant-time compare, CSP, cache headers, Nginx `always`. |

### 2.3. Cơ chế đồng bộ tuyệt đối giữa `src/template.js` và `public/maintenance.html`

Để đảm bảo bản chạy trên Cloudflare Worker và bản tĩnh (`maintenance-page/public/maintenance.html` cho Nginx/Pages/offline preview) **không bao giờ lệch nhau**:

1. **Nguồn sự thật duy nhất (Single Source of Truth):** `maintenance-page/src/template.js` export:
   - `DEFAULT_TEMPLATE_CONFIG`: object cấu hình mặc định (brand `WriteBuddy`, `defaultLang: "vi"`, nội dung VI/EN chuẩn, `step: 2`, `totalSteps: 4`, `estimatedEndTime: ""`, `supportEmail: "support@writebuddy.vn"`, `statusUrl: ""`).
   - `escapeHtml(input)`: escape 6 ký tự `&`, `<`, `>`, `"`, `'`, `` ` `` thành HTML entities.
   - `serializeJsonForScript(data)`: `JSON.stringify(data)` sau đó thay thế `<` → `\u003c`, `>` → `\u003e`, `&` → `\u0026`, ký tự dòng `U+2028` → `\u2028`, `U+2029` → `\u2029` để tuyệt đối không thể thoát khỏi thẻ `<script id="maintenance-config" type="application/json">`.
   - `sanitizeExternalUrl(url)`: chỉ cho phép `https:` hoặc `http:` sau khi parse qua `new URL()`; mọi scheme khác (`javascript:`, `data:`, `vbscript:`) hoặc chuỗi lỗi trả về `""`.
   - `renderMaintenanceHtml(config, options = {})`: hàm thuần (pure, deterministic — không gọi `Date.now()` hoặc `Math.random()` bên trong) nhận `{ nonce = null }`:
     - Khi `nonce` là chuỗi hợp lệ (Worker runtime): gắn `nonce="${escapeHtml(nonce)}"` vào đúng 1 thẻ `<style>` và 1 thẻ `<script>` thực thi.
     - Khi `nonce` là `null` (static build): bỏ thuộc tính `nonce` để file chạy được trực tiếp trên `file://`, Cloudflare Pages và Nginx.
2. **Build & Drift-Check Script (`maintenance-page/scripts/build-html.mjs`):**
   - Chạy `node scripts/build-html.mjs`: import `{ DEFAULT_TEMPLATE_CONFIG, renderMaintenanceHtml }` từ `../src/template.js`, render ra chuỗi HTML chuẩn bắt đầu bằng `<!DOCTYPE html>` ở byte đầu tiên (comment `<!-- GENERATED BY scripts/build-html.mjs FROM src/template.js — DO NOT EDIT DIRECTLY -->` đặt ngay sau `<!DOCTYPE html>` để không kích hoạt Quirks Mode), ghi vào `public/maintenance.html` với line-ending LF (`\n`).
   - Chạy `node scripts/build-html.mjs --check`: render trong bộ nhớ và so sánh byte-for-byte với `public/maintenance.html`. Nếu khác nhau hoặc thiếu file → in thông báo chỉ rõ lệnh `npm run build` và thoát mã lỗi `exit(1)`.
3. **Ràng buộc tương thích CSP cho phần giao diện từ `plans/design-spec.md`:**
   - **Cấm** mọi thuộc tính inline event handler (`onclick=`, `onload=`, v.v.) → gắn sự kiện bằng `addEventListener` trong inline `<script>` duy nhất.
   - **Cấm** mọi thuộc tính HTML `style="..."` và **cấm** `el.setAttribute("style", ...)` trong JS → sử dụng CSS class và/hoặc CSSOM (`el.style.width = ...`) hoặc phần tử `<progress>` để tương thích tuyệt đối với `style-src 'nonce-<N>'`.
   - SVG dùng presentation attributes (`fill`, `stroke`, `viewBox`) hoặc CSS class, không dùng `style="..."`.
   - **Cấm** mọi URL tài nguyên ngoài (`https://fonts.googleapis.com`, `https://cdn.*`, `<img src="http...">`, `@import url(...)`). Chỉ dùng system font stack và inline SVG.

---

## 3. Kiến trúc Cloudflare Worker & API Contract

### 3.1. Luồng xử lý dữ liệu (Request Data Flow)

```mermaid
flowchart TD
    Req["Incoming HTTP Request"] --> Cfg["1. Load Config: defaults <- env <- safe KV overlay"]
    Cfg --> IsStatus{"2. Path == /_maintenance/status?"}
    IsStatus -- "Yes (GET/HEAD)" --> ResStatus["200 JSON status + no-store headers"]
    IsStatus -- "No" --> IsMaint{"3. maintenanceMode == true?"}
    IsMaint -- "No" --> Origin["Pass-through: fetch(request)"]
    IsMaint -- "Yes" --> HasQ{"4a. Query ?maintenance_bypass=..."}
    HasQ -- "Valid secret (non-empty, const-time)" --> SetCookie["302 Redirect to clean same-origin URL + Set-Cookie HttpOnly Secure + no-store + no-referrer"]
    HasQ -- "Invalid or absent" --> BypassCheck{"4b. Valid Bypass Cookie OR X-Maintenance-Bypass Header OR CF-Connecting-IP in BYPASS_IPS?"}
    BypassCheck -- "Yes" --> Origin
    BypassCheck -- "No" --> ScopeCheck{"5. Scope == 'all' OR normalized path matches LOGIN_PATHS?"}
    ScopeCheck -- "No" --> Origin
    ScopeCheck -- "Yes" --> Preflight{"6. CORS Preflight OPTIONS + Origin in CORS_ALLOW_ORIGINS?"}
    Preflight -- "Yes" --> Res204["204 No Content + CORS headers + Vary: Origin + no-store"]
    Preflight -- "No" --> Negotiate{"7. Content Negotiation: API / Non-GET-HEAD / JSON Accept?"}
    Negotiate -- "JSON" --> ResJson["503 JSON + Retry-After + no-store + security headers"]
    Negotiate -- "HTML" --> GenNonce["Generate 128-bit CSPRNG nonce"]
    GenNonce --> ResHtml["503 HTML (renderMaintenanceHtml) + CSP nonce + Retry-After + no-store + security headers"]
```

### 3.2. Schema cấu hình & Thứ tự ưu tiên

**Thứ tự ưu tiên (thấp → cao):** `Built-in Safe Defaults` → `env` (`wrangler.toml [vars]` & Cloudflare Secrets) → `MAINTENANCE_KV.get("maintenance_config")` (chỉ ghi đè các field hợp lệ, **không bao giờ** cho phép KV ghi đè `BYPASS_SECRET`).

| Biến môi trường (`env`) | Khóa JSON trong KV (`maintenance_config`) | Kiểu dữ liệu | Mặc định | Quy tắc xác thực & Sanitization |
| :--- | :--- | :--- | :--- | :--- |
| `MAINTENANCE_MODE` | `maintenanceMode` | `"true" \| "false"` (env) / `boolean` (KV) | `false` | Chỉ nhận `true`/`"true"` (case-insensitive) là bật; giá trị khác là `false`. |
| `MAINTENANCE_SCOPE` | `scope` | `"all" \| "login"` | `"all"` | Normalize lowercase; giá trị không hợp lệ fallback về `"all"` (fail-safe khi cutover). |
| `LOGIN_PATHS` | `loginPaths` | Comma-string (env) / `string[]` (KV) | `["/login", "/signin", "/register", "/forgot-password", "/auth/*", "/oauth/*", "/api/auth/*"]` | Trim, bỏ phần tử rỗng, chuẩn hóa prefix `/`; nếu kết quả rỗng fallback về mặc định. |
| `APP_NAME` | `appName` | `string` | `"WriteBuddy"` | Trim, cắt tối đa 80 ký tự; escape HTML khi render. |
| `DEFAULT_LANG` | `defaultLang` | `"vi" \| "en"` | `"vi"` | Chỉ chấp nhận `"vi"` hoặc `"en"`, ngoài ra fallback `"vi"`. |
| `MESSAGE_VI` | `messageVi` | `string` | `"Hệ thống WriteBuddy đang nâng cấp hạ tầng sang Cloudflare để cải thiện tốc độ và độ ổn định. Vui lòng thử lại sau ít phút."` | Trim, cắt tối đa 500 ký tự; escape HTML khi render. |
| `MESSAGE_EN` | `messageEn` | `string` | `"WriteBuddy is currently migrating infrastructure to Cloudflare for better speed and reliability. Please try again in a few minutes."` | Trim, cắt tối đa 500 ký tự; escape HTML khi render. |
| `ESTIMATED_END_TIME` | `estimatedEndTime` | ISO-8601 UTC `string` | `""` (→ `null` trong JSON) | Xác thực bằng `Date.parse()`; nếu không hợp lệ chuẩn hóa thành `null`. |
| `MIGRATION_STEP` | `step` | `integer` | `2` | Parse int; clamp trong `[0, totalSteps]`. |
| `MIGRATION_TOTAL_STEPS` | `totalSteps` | `integer` | `4` | Parse int; clamp trong `[1, 10]`. |
| `SUPPORT_EMAIL` | `supportEmail` | `string` | `"support@writebuddy.vn"` | Kiểm tra định dạng email đơn giản (`^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$`); nếu sai → `""`. |
| `STATUS_URL` | `statusUrl` | `string` | `""` | Chỉ chấp nhận URL `https:` hoặc `http:`; mọi scheme khác → `""`. |
| `BYPASS_IPS` | `bypassIps` | Comma-string (env) / `string[]` (KV) | `[]` | Trim từng IP, bỏ chuỗi rỗng; so khớp chính xác với header `CF-Connecting-IP`. |
| `BYPASS_SECRET` *(Secret)* | *(KHÔNG hỗ trợ qua KV)* | `string` | `""` (tắt bypass secret) | Cài qua `wrangler secret put BYPASS_SECRET`, không commit vào `wrangler.toml`. Chuỗi rỗng/chỉ có khoảng trắng **không bao giờ khớp**. |
| `CORS_ALLOW_ORIGINS` | `corsAllowOrigins` | Comma-string (env) / `string[]` (KV) | `""` (`[]`) | Danh sách origin chuẩn (`https://app.example.com`) được phép CORS preflight + đọc body 503 JSON. |

**Xử lý lỗi KV an toàn:**
- Nếu `env.MAINTENANCE_KV` không được bind (`undefined`) → bỏ qua bước đọc KV, dùng `env` + defaults.
- Nếu `await env.MAINTENANCE_KV.get("maintenance_config")` trả `null`, throw exception (timeout/network), hoặc `JSON.parse()` lỗi / không phải plain object → bắt lỗi bằng `try/catch`, ghi log có cấu trúc `console.error("[maintenance] KV load failed", { reason })` (không log secret), tiếp tục dùng cấu hình từ `env` + defaults. **Tuyệt đối không để lỗi KV sinh HTTP 500.**
- **Lưu ý vận hành KV:** Cloudflare KV có tính nhất quán sau cùng (eventual consistency) và edge cache mặc định ~60 giây. Khi cần tắt bảo trì tức thì trên toàn cầu, runbook hướng dẫn cập nhật KV kết hợp xác minh qua `/_maintenance/status` sau 60s (hoặc đổi `MAINTENANCE_MODE` qua `wrangler deploy` nếu cần propagate nhanh hơn).

### 3.3. Quy tắc Path Matching cho `MAINTENANCE_SCOPE = "login"`

Hàm thuần `normalizePath(rawPathname)` và `matchesLoginPaths(rawPathname, loginPaths)`:
1. Giải mã percent-encoding an toàn (`try { decodeURIComponent(p) } catch { p }`), lặp tối đa 1 lần để phát hiện `/%6cogin` mà không lỗi với `%` sai chuẩn.
2. Thay thế nhiều dấu `/` liên tiếp (`//` → `/`).
3. Chuyển về chữ thường (`toLowerCase()`).
4. Xóa trailing slash nếu độ dài > 1 (`/login/` → `/login`, giữ nguyên `/`).
5. Quy tắc so khớp từng pattern (đã chuẩn hóa tương tự):
   - **Prefix wildcard** kết thúc bằng `/*` (ví dụ `/auth/*`, `/api/auth/*`): lấy `prefix = pattern.slice(0, -2)` (ví dụ `/auth`). Khớp khi `path === prefix` HOẶC `path.startsWith(prefix + "/")`. Nhờ dấu `/` ranh giới, `/auth/*` khớp `/auth`, `/auth/callback`, `/auth/v1/token` nhưng **không khớp** `/authorize` hay `/auth-health`.
   - **Exact path** (ví dụ `/login`, `/signin`): khớp chính xác `path === pattern`. `/login` và `/Login/` đều khớp, nhưng `/login-guide` **không khớp**.

### 3.4. Chuẩn HTTP Semantics, Headers & Content Negotiation

#### A. Header chuẩn trên phản hồi `503 Service Unavailable`
- **Status:** `503 Service Unavailable`
- **`Retry-After` (động):**
  - `remaining = Math.ceil((Date.parse(config.estimatedEndTime) - nowMs) / 1000)`
  - Nếu `estimatedEndTime` hợp lệ và `remaining > 0`: `Math.min(86400, Math.max(60, remaining))` (clamp `[60, 86400]` giây).
  - Nếu thiếu, sai định dạng, hoặc đã quá giờ (`remaining <= 0`): fallback `300`.
- **Chống cache & SEO:**
  - `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`
  - `Pragma: no-cache`
  - `Expires: 0`
  - `X-Robots-Tag: noindex, nofollow`
  - `Vary: Accept, Origin`
- **Security Headers:**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - Riêng phản hồi HTML bổ sung CSP chặt chẽ dùng nonce ngẫu nhiên 128-bit per-request (`crypto.getRandomValues(new Uint8Array(16))` mã hóa base64url):
    ```http
    Content-Security-Policy: default-src 'none'; style-src 'nonce-<NONCE>'; script-src 'nonce-<NONCE>'; img-src 'self' data:; connect-src 'self'; font-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
    ```

#### B. Quy tắc Content Negotiation (HTML vs JSON)
Hàm `wantsJsonResponse(request, normalizedPath)` trả về `true` (phản hồi `503` JSON) nếu **bất kỳ** điều kiện nào sau đây thỏa:
1. `method` không phải `GET` và không phải `HEAD` (ví dụ `POST /login`, `PUT`, `PATCH`, `DELETE`).
2. `normalizedPath === "/api"` hoặc `normalizedPath.startsWith("/api/")`.
3. Header `X-Requested-With` bằng `xmlhttprequest` (case-insensitive).
4. Header `Sec-Fetch-Dest` bằng `empty` và `Sec-Fetch-Mode` thuộc `{cors, same-origin}`.
5. Header `Accept` chứa `application/json` hoặc `+json` mà **không** ưu tiên `text/html` hơn (hoặc có `Accept` cụ thể không chứa `text/html` và không chứa `*/*`, ví dụ `Accept: application/json`).

Ngược lại (trình duyệt `GET`/`HEAD` có `Accept: text/html`, `Sec-Fetch-Mode: navigate`, hoặc `GET` mặc định `*/*` trên non-API path) → trả `503` HTML. Với `HEAD`, giữ nguyên toàn bộ headers nhưng `body = null`.

#### C. CORS Preflight (`OPTIONS`)
- Khi request có `method === "OPTIONS"`, tồn tại `Origin` và `Access-Control-Request-Method`:
  - Nếu `Origin` khớp trong `config.corsAllowOrigins`: trả `204 No Content` kèm `Access-Control-Allow-Origin: <Origin>`, `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`, `Access-Control-Allow-Headers: <requested or Content-Type, Authorization, X-Maintenance-Bypass>`, `Access-Control-Max-Age: 60`, `Vary: Origin`, `Cache-Control: no-store`.
  - Khi phản hồi `503` JSON thực tế có `Origin` nằm trong `config.corsAllowOrigins`: đính kèm `Access-Control-Allow-Origin: <Origin>` để SPA đọc được JSON bảo trì thay vì lỗi mạng CORS.
  - Nếu `Origin` không nằm trong `corsAllowOrigins`: **không** thêm `Access-Control-Allow-Origin` và trả `503` JSON bình thường.

#### D. Contract JSON cho `503` API Response
```json
{
  "status": "maintenance",
  "code": "SERVICE_UNAVAILABLE",
  "message": "Hệ thống WriteBuddy đang nâng cấp hạ tầng sang Cloudflare để cải thiện tốc độ và độ ổn định. Vui lòng thử lại sau ít phút.",
  "messageEn": "WriteBuddy is currently migrating infrastructure to Cloudflare for better speed and reliability. Please try again in a few minutes.",
  "estimatedEndTime": "2026-12-18T10:00:00Z",
  "retryAfter": 300,
  "step": 2,
  "totalSteps": 4
}
```
*(Nếu không cấu hình `ESTIMATED_END_TIME`, giá trị `estimatedEndTime` là `null`.)*

#### E. Contract cho Endpoint `GET /_maintenance/status`
- Luôn xử lý **trước** logic chặn bảo trì, trả HTTP **`200 OK`** (hỗ trợ cả `HEAD /_maintenance/status`).
- Headers: `Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- Payload chính xác 5 trường (không lộ secret, không lộ bypass IP, không lộ origin):
```json
{
  "maintenance": true,
  "estimatedEndTime": "2026-12-18T10:00:00Z",
  "step": 2,
  "totalSteps": 4,
  "serverTime": "2026-12-18T07:30:00.000Z"
}
```
- **Hành vi client trên trang bảo trì:** Khi nhận `maintenance: false` từ `/_maintenance/status`, trang hiển thị thông báo hệ thống đã sẵn sàng và tự reload (`window.location.reload()`) sau 1 giây (hoặc ngay lập tức khi user bấm nút kiểm tra).

### 3.5. Cơ chế Ops/Admin Bypass (Bảo mật cao)

Hàm `timingSafeEqualString(a, b)`:
- Trước khi so sánh, kiểm tra bắt buộc: `if (typeof a !== "string" || typeof b !== "string" || b.trim().length === 0) return false;` → **`BYPASS_SECRET` rỗng/chưa cấu hình không bao giờ khớp**.
- Băm SHA-256 (`crypto.subtle.digest("SHA-256", utf8Bytes)`) cho cả `a` và `b` → thu được 2 mảng 32 byte có độ dài cố định (loại bỏ hoàn toàn rò rỉ độ dài secret qua timing), sau đó XOR từng byte trong vòng lặp cố định 32 lần (`diff |= hashA[i] ^ hashB[i]`) và trả về `diff === 0`.

Token cookie: `deriveBypassCookieToken(secret)` = hex của `SHA-256("wb-maintenance-bypass-v1:" + secret)`.
- **Không lưu raw `BYPASS_SECRET` trong cookie**; khi đổi `BYPASS_SECRET`, mọi cookie cũ tự động vô hiệu.

Bốn bước kiểm tra bypass theo thứ tự (khi `maintenanceMode === true`):
1. **Query flow (`?maintenance_bypass=<secret>`):**
   - Nếu khớp `BYPASS_SECRET` (constant-time):
     - Xóa tham số `maintenance_bypass` khỏi `url.searchParams`, giữ nguyên pathname và các tham số khác; tạo `Location` tương đối cùng origin (`pathname + search`, đảm bảo bắt đầu bằng `/` và không bắt đầu bằng `//` để chặn open redirect).
     - Trả HTTP `302 Found` với:
       - `Location: <clean-relative-path>`
       - `Set-Cookie: wb_maintenance_bypass=<derivedToken>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`
       - `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`
       - `Pragma: no-cache`
       - `Referrer-Policy: no-referrer`
       - `X-Robots-Tag: noindex, nofollow`
   - Nếu không khớp (hoặc `BYPASS_SECRET` rỗng): **không redirect**, đi tiếp xuống nhánh trả `503`.
2. **Cookie flow (`Cookie: ... wb_maintenance_bypass=<token>`):**
   - Parse cookie an toàn theo dấu `;`, tách ở dấu `=` đầu tiên, so sánh constant-time với `deriveBypassCookieToken(config.bypassSecret)`. Khớp → pass-through `fetch(request)`.
3. **Header flow (`X-Maintenance-Bypass: <secret>`):**
   - So sánh constant-time với `config.bypassSecret`. Khớp → pass-through `fetch(request)`. (Khuyến nghị ưu tiên cho smoke-test bằng `curl`/CI thay vì query param).
4. **IP Allowlist (`CF-Connecting-IP`):**
   - Đọc duy nhất header `CF-Connecting-IP` (tuyệt đối **không** tin `X-Forwarded-For` vì client có thể giả mạo). So khớp chính xác với danh sách `config.bypassIps`. Khớp → pass-through `fetch(request)`.

### 3.6. Đặc tả Nginx Fallback (`maintenance-page/nginx/maintenance.conf.example`)

Dùng trên on-premise VPS trước khi chuyển DNS sang Cloudflare (hoặc khi chưa bật proxy Cloudflare):
- Bật/tắt tức thời không cần sửa config bằng file cờ `/var/www/maintenance/maintenance.flag` (`if (-f /var/www/maintenance/maintenance.flag)`).
- Hỗ trợ IP bypass bằng block `geo $maintenance_bypass { default 0; 203.0.113.10 1; }`.
- Endpoint `location = /_maintenance/status` trả `200` JSON tương thích với trang bảo trì kèm `add_header Cache-Control "no-store, no-cache, must-revalidate, max-age=0" always;`.
- Phân tách `/api/` (trả `503` JSON) và các route khác (`error_page 503 @maintenance;` phục vụ `/var/www/maintenance/maintenance.html`).
- **Quy tắc bắt buộc trên Nginx:** Mọi chỉ thị `add_header` (`Retry-After`, `Cache-Control`, `Pragma`, `X-Robots-Tag`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) **PHẢI có từ khóa `always`** ở cuối; nếu thiếu `always`, Nginx mặc định bỏ qua toàn bộ header trên mã lỗi `503`.

---

## 4. Phân tích Failure Modes, Edge Cases & Biện pháp phòng ngừa

| ID | Failure Mode | Khả năng × Tác động | Nguyên nhân gốc | Biện pháp phòng ngừa (Mitigation) trong kiến trúc | Cách kiểm chứng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FM-01** | Cloudflare Edge hoặc trình duyệt cache nhầm HTTP 503 sau khi kết thúc bảo trì | Cao × Cao | Thiếu header chống cache, CDN cache status 503, hoặc thiếu `always` trên Nginx | Gắn `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Robots-Tag: noindex, nofollow`, `Vary: Accept, Origin` trên mọi phản hồi 503/302/status; Nginx dùng `add_header ... always;`; không dùng `caches.default` cho 503. | `TC-10`, `TC-11`, `TC-30` |
| **FM-02** | SPA gọi `POST /login` hoặc `/api/auth/*` nhận HTML thay vì JSON (hoặc lỗi CORS preflight) | Cao × Cao | Chặn mọi request bằng HTML mà không phân biệt `Accept`/method/path hoặc không xử lý `OPTIONS` | `wantsJsonResponse()` ưu tiên method non-GET/HEAD, `/api/*`, `X-Requested-With`, `Sec-Fetch-*`, `Accept: application/json`; trả JSON schema chuẩn; hỗ trợ `OPTIONS` preflight `204` cho `CORS_ALLOW_ORIGINS`. | `TC-12`, `TC-13`, `TC-14`, `TC-15` |
| **FM-03** | Vòng lặp redirect khi đang bảo trì hoặc khi dùng `?maintenance_bypass` | Trung bình × Cao | Redirect user sang `/maintenance` gây xung đột với auth redirect; hoặc query bypass redirect lại chính URL có query param / open redirect `//evil.com` | Trả `503` **in-place** tại URL gốc (không bao giờ redirect user thường). Query bypass xóa `maintenance_bypass`, chỉ redirect relative path bắt đầu bằng `/` (không `//`), và nếu secret sai thì trả `503` thẳng không redirect. | `TC-19`, `TC-20`, `TC-23` |
| **FM-04** | Rò rỉ `maintenance_bypass` secret qua `Referer`, browser history hoặc cookie plaintext | Trung bình × Cao | Giữ nguyên query param trên thanh địa chỉ, thiếu `Referrer-Policy`, hoặc lưu raw secret trong cookie | Redirect `302` tức thì xóa query param + `Referrer-Policy: no-referrer` + `Cache-Control: no-store`; cookie chứa SHA-256 token dẫn xuất với `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`; ưu tiên `X-Maintenance-Bypass` header cho ops/CI. | `TC-19`, `TC-21`, `TC-22` |
| **FM-05** | Payload JSON trong `MAINTENANCE_KV` sai định dạng hoặc KV timeout làm crash Worker (HTTP 500) | Trung bình × Cao | Gọi `JSON.parse()` không `try/catch`, hoặc giả định `env.MAINTENANCE_KV` luôn tồn tại | Bọc `KV.get()` + `JSON.parse()` trong `try/catch`; xác thực từng trường độc lập (trường lỗi fallback về `env`/default); hoạt động hoàn hảo khi không bind KV. | `TC-02`, `TC-03`, `TC-04` |
| **FM-06** | XSS khi render cấu hình động (`APP_NAME`, `SUPPORT_EMAIL`, `MESSAGE_*`, `STATUS_URL`, `ESTIMATED_END_TIME`) | Trung bình × Nghiêm trọng | Nội suy chuỗi trực tiếp vào HTML, thuộc tính `href`, hoặc thẻ `<script>` | `escapeHtml()` cho mọi text/attribute; `sanitizeExternalUrl()` chặn `javascript:`/`data:`; `serializeJsonForScript()` thoát `<`, `>`, `&`, `U+2028`, `U+2029` trong `<script type="application/json">`; CSP nonce per-request không `'unsafe-inline'`. | `TC-24`, `TC-25` |
| **FM-07** | Đồng hồ đếm ngược hiển thị số âm hoặc `NaN` khi bảo trì quá giờ dự kiến | Cao × Trung bình | `endTime - now < 0` hoặc `ESTIMATED_END_TIME` rỗng/sai định dạng | Client clamp `remainingMs = Math.max(0, diff)`, chuyển sang trạng thái "Đang hoàn tất bước cuối..." / "Finalizing last steps..." khi `<= 0` và ẩn đồng hồ khi `estimatedEndTime` là `null`; server `Retry-After` fallback về `300`. | `TC-11`, `TC-28` |
| **FM-08** | Mở tĩnh `public/maintenance.html` qua `file://` hoặc Nginx thiếu `/_maintenance/status` gây lỗi JS | Trung bình × Trung bình | `fetch("/_maintenance/status")` thất bại CORS/file protocol và không bắt lỗi | JS kiểm tra `location.protocol === "file:"` để hiển thị trạng thái preview an toàn; mọi `fetch` bọc `try/catch` với `AbortController` timeout (5s) và kiểm tra `res.ok && contentType.includes("json")`, fallback hiển thị thông báo thân thiện. | `TC-29` |
| **FM-09** | `BYPASS_SECRET` rỗng hoặc chưa đặt khớp nhầm với header/query rỗng | Thấp × Nghiêm trọng | So sánh `"" === ""` khi quên cấu hình secret | Guard cứng `secret.trim().length > 0` trước mọi so sánh constant-time trên query, cookie và header. | `TC-18` |
| **FM-10** | Lệch nội dung giữa `src/template.js` và `public/maintenance.html`, hoặc lọt URL CDN ngoài | Trung bình × Trung bình | Sửa tay trực tiếp `public/maintenance.html` hoặc copy nhầm link Google Fonts | `scripts/build-html.mjs --check` kiểm tra khớp byte-for-byte; test tĩnh quét regex cấm mọi external script/style/font/img URL. | `TC-26`, `TC-27` |
| **FM-11** | Giả mạo IP bypass bằng header `X-Forwarded-For` | Trung bình × Cao | Đọc nhầm `X-Forwarded-For` thay vì header do Cloudflare đóng dấu | Chỉ đọc `CF-Connecting-IP`; kiểm thử xác nhận `X-Forwarded-For` bị bỏ qua hoàn toàn. | `TC-22` |

---

## 5. Lộ trình triển khai, Tương thích ngược & Kế hoạch Rollback

### 5.1. Biểu đồ phụ thuộc các pha

```mermaid
flowchart LR
    P0A["Phase 0A: Architecture Plan (Planner)"] --> P1["Phase 1: Core Implementation & Tests (Fullstack Dev)"]
    P0B["Phase 0B: UI/UX Spec (UI/UX Designer)"] --> P1
    P1 --> P2A["Phase 2A: README & Runbook (Docs Manager)"]
    P1 --> P2B["Phase 2B: Automated QA Gate (Tester)"]
    P1 --> P2C["Phase 2C: Security & Code Review (Code Reviewer)"]
    P2A --> P3["Phase 3: Cutover & Ops Deployment"]
    P2B --> P3
    P2C --> P3
```

### 5.2. Tương thích ngược & Chiến lược Cutover VPS → Cloudflare

1. **Giai đoạn chuẩn bị (T-24h, không ảnh hưởng traffic thực):**
   - Deploy Cloudflare Worker từ `/data/projects/writebuddy-maintenance-page/maintenance-page/` với `MAINTENANCE_MODE = "false"` lên route ứng dụng (hoặc staging route trước) để kiểm chứng pass-through 100% trong suốt.
   - Đặt `BYPASS_SECRET` bằng `wrangler secret put BYPASS_SECRET` và cấu hình `BYPASS_IPS`.
   - Copy `public/maintenance.html` và cấu hình mẫu Nginx lên VPS nhưng **chưa tạo** `maintenance.flag`.
2. **Giai đoạn khóa đăng nhập trước cutover (tùy chọn, T-15m):**
   - Bật `maintenanceMode: true`, `scope: "login"` qua KV (hoặc env) để chặn đăng nhập/đăng ký mới trong khi các phiên đang mở kết thúc gọn gàng.
3. **Giai đoạn Cutover toàn hệ thống (T-0):**
   - Tạo `/var/www/maintenance/maintenance.flag` trên VPS (bảo vệ traffic còn đi thẳng về IP VPS do DNS cache).
   - Chuyển `scope: "all"` và cập nhật `step` (`1` → `2` → `3` → `4`) trên Cloudflare KV theo tiến độ migrate DB/app.
   - Đội Ops kiểm tra ứng dụng trên hạ tầng Cloudflare mới bằng `X-Maintenance-Bypass` hoặc `?maintenance_bypass=<secret>`.
4. **Mở lại dịch vụ (Go-Live):**
   - Đặt `maintenanceMode: false` (KV hoặc `wrangler deploy`).
   - Kiểm tra `GET /_maintenance/status` trả `{"maintenance":false,...}`.
   - Trang bảo trì đang mở ở tab người dùng tự nhận trạng thái qua polling và reload vào ứng dụng mới.

### 5.3. Kế hoạch Rollback theo từng pha

- **Rollback Phase 1 / Phase 2 (Mã nguồn):** Toàn bộ deliverable nằm độc lập trong `/data/projects/writebuddy-maintenance-page/maintenance-page/` không sửa code ứng dụng gốc; revert bằng cách xóa/revert thư mục này mà không gây ảnh hưởng dây chuyền.
- **Rollback vận hành trên Cloudflare (khi cutover gặp sự cố hoặc mở lại sớm):**
  - *Tắt nhanh trang bảo trì:* Cập nhật KV `maintenance_config` với `{"maintenanceMode": false}` HOẶC chạy `wrangler deploy` với `MAINTENANCE_MODE = "false"` HOẶC gỡ Worker Route trên Cloudflare Dashboard (tác dụng ngay lập tức ở Edge).
  - *Trở về VPS cũ:* Giữ `maintenanceMode: true` trong khi trỏ DNS/Origin về VPS, xóa `/var/www/maintenance/maintenance.flag` trên VPS, kiểm tra health check VPS bằng bypass, sau đó tắt `maintenanceMode: false`.

### 5.4. Extension Trace (Biến thể mở rộng tương lai — không xây sớm)

- **Biến thể hợp lý tiếp theo:** Cấu hình bảo trì theo từng subdomain / tenant (`app.writebuddy.vn` vs `admin.writebuddy.vn`).
- **Contract giữ nguyên:** Hàm `resolveConfig(env, request)` trong `src/worker.js` và toàn bộ `renderMaintenanceHtml(config, options)` không cần đổi chữ ký.
- **Phần cần thay đổi nếu triển khai về sau:** Chỉ thêm bước tra cứu KV key `maintenance_config:${hostname}` trước khi fallback về `maintenance_config`.
- **Quyết định v1 (KISS/YAGNI):** Chưa thêm logic multi-tenant ở v1; giữ 1 key `maintenance_config` duy nhất để giảm độ phức tạp và rủi ro cấu hình nhầm khi cutover.

---

## 6. Ma trận kiểm thử (Test Matrix) & Lệnh xác minh

### 6.1. Tiêu chí nghiệm thu & Lệnh chạy chuẩn

File `/data/projects/writebuddy-maintenance-page/maintenance-page/package.json` khai báo `"type": "module"`, không có `dependencies`/`devDependencies`, với 4 scripts:

```json
{
  "name": "writebuddy-maintenance-page",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "node scripts/build-html.mjs",
    "check:sync": "node scripts/build-html.mjs --check",
    "test": "node --test tests/worker.test.mjs",
    "verify": "npm run check:sync && npm test"
  }
}
```

**Lệnh xác minh bắt buộc cho `Fullstack Dev` và `Tester`:**
```bash
cd /data/projects/writebuddy-maintenance-page/maintenance-page

# 1. Xác nhận đồng bộ tuyệt đối giữa src/template.js và public/maintenance.html
npm run check:sync

# 2. Chạy toàn bộ bộ test tự động (Node built-in test runner, 0 npm install)
npm test

# 3. Chạy tổng hợp cổng kiểm chứng
npm run verify

# 4. Kiểm tra tĩnh không tồn tại URL tài nguyên ngoài (CDN/font/script) trong public/maintenance.html
node -e '
const fs = require("node:fs");
const html = fs.readFileSync("public/maintenance.html", "utf8");
const markupOnly = html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
const forbiddenAll = [
  /<script[^>]+src=/i,
  /<link[^>]+rel=["\x27]?stylesheet/i,
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i,
  /@import\s+url\(/i
];
const forbiddenMarkup = [
  /\bon[a-z]+\s*=/i,
  /\bstyle\s*=\s*["\x27]/i
];
const hits = [
  ...forbiddenAll.filter((re) => re.test(html)),
  ...forbiddenMarkup.filter((re) => re.test(markupOnly))
];
if (hits.length) { console.error("Forbidden patterns found:", hits); process.exit(1); }
if (!html.startsWith("<!DOCTYPE html>")) { console.error("Must start with <!DOCTYPE html>"); process.exit(1); }
console.log("Static HTML audit PASSED");
'
```

*(Ghi chú: Môi trường container hiện không cài sẵn `wrangler` CLI; toàn bộ unit/integration test chạy trực tiếp bằng Node `v24.24.0` với mock `env`, mock `MAINTENANCE_KV`, và mock global `fetch` để xác minh pass-through. Kiểm thử live trên Cloudflare Edge bằng `wrangler dev` / `wrangler deploy` thực hiện ở bước Ops deploy).*

### 6.2. Ma trận Test Case chi tiết (`maintenance-page/tests/worker.test.mjs`)

| ID | Nhóm | Tình huống kiểm thử (Input) | Kết quả kỳ vọng (Assertions) |
| :--- | :--- | :--- | :--- |
| **TC-01** | Config | `MAINTENANCE_MODE="false"`, không có KV | Gọi pass-through origin `fetch(request)`, trả nguyên status/body của origin (không trả 503). |
| **TC-02** | Config & KV | `MAINTENANCE_MODE="false"` ở env, nhưng `MAINTENANCE_KV["maintenance_config"]` có `{"maintenanceMode":true,"step":3}` | KV ghi đè thành công: trả `503`, `step: 3`, các trường không có trong KV vẫn lấy từ env/defaults. |
| **TC-03** | KV Resilience | `MAINTENANCE_KV["maintenance_config"]` chứa JSON hỏng `"{invalid-json"` | Worker **không crash 500**; fallback an toàn về cấu hình `env` + defaults. |
| **TC-04** | KV Resilience | `MAINTENANCE_KV.get()` ném ngoại lệ `Error("KV timeout")` hoặc `env.MAINTENANCE_KV` là `undefined` | Worker **không crash 500**; fallback an toàn về cấu hình `env` + defaults. |
| **TC-05** | KV Security | KV chứa `"bypassSecret": "attacker-secret"` trong khi env `BYPASS_SECRET="real-secret"` | KV **không được phép** ghi đè `BYPASS_SECRET`; request gửi `"attacker-secret"` vẫn bị chặn `503`. |
| **TC-06** | Scope | `MAINTENANCE_SCOPE="all"`, `GET /dashboard` | Trả `503` HTML. |
| **TC-07** | Scope | `MAINTENANCE_SCOPE="login"`, `GET /dashboard` và `GET /pricing` | Pass-through tới origin (không chặn). |
| **TC-08** | Scope | `MAINTENANCE_SCOPE="login"`, `GET /Login/`, `GET /signin`, `GET /auth/google/callback`, `POST /api/auth/login`, `GET /%6cogin` | Đều khớp `LOGIN_PATHS` sau chuẩn hóa → trả `503` (HTML cho GET trang, JSON cho POST/API). |
| **TC-09** | Scope Boundary | `MAINTENANCE_SCOPE="login"`, `GET /authorize`, `GET /login-help`, `GET /auth-status` | **Không khớp** (kiểm chứng ranh giới wildcard `/auth/*` và exact `/login`) → pass-through tới origin. |
| **TC-10** | HTTP Headers | `GET /` khi `MAINTENANCE_MODE="true"`, `Accept: text/html` | Status `503`; có đủ `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Vary: Accept, Origin`, và `Content-Security-Policy` chứa đúng `nonce-<N>` trùng với thẻ `<style>` và `<script>` trong HTML. |
| **TC-11** | Retry-After | (a) `ESTIMATED_END_TIME` còn 900s; (b) còn 15s (dưới min); (c) còn 200000s (trên max); (d) đã quá hạn -120s; (e) chuỗi rỗng/sai định dạng | `Retry-After` lần lượt là: (a) `900` (±1s); (b) `60`; (c) `86400`; (d) `300`; (e) `300`. |
| **TC-12** | Content Neg. | `POST /login` với `Accept: text/html` hoặc `Accept: */*` | Trả `503` **JSON** (vì method là `POST`), đầy đủ 8 trường `{ status, code, message, messageEn, estimatedEndTime, retryAfter, step, totalSteps }`. |
| **TC-13** | Content Neg. | `GET /api/auth/session` với `Accept: text/html,application/xhtml+xml` | Trả `503` **JSON** (vì path thuộc `/api/*`). |
| **TC-14** | Content Neg. | `GET /login` với `Accept: application/json` hoặc `X-Requested-With: XMLHttpRequest` | Trả `503` **JSON**. `HEAD /login` với `Accept: text/html` trả `503`, `Content-Type: text/html`, body rỗng. |
| **TC-15** | CORS | `OPTIONS /api/auth/login` với `Origin: https://app.writebuddy.vn`, `Access-Control-Request-Method: POST`: (a) Origin trong `CORS_ALLOW_ORIGINS`; (b) Origin ngoài danh sách | (a) Trả `204` + `Access-Control-Allow-Origin: https://app.writebuddy.vn` + `Vary: Origin` + `Cache-Control: no-store`; request `POST` kế tiếp trả `503` JSON có `Access-Control-Allow-Origin`. (b) Không có `Access-Control-Allow-Origin`. |
| **TC-16** | Status API | `GET /_maintenance/status` khi `MAINTENANCE_MODE="true"` | Trả HTTP **`200`**, `Cache-Control: no-store...`, JSON chính xác 5 khóa `{ maintenance: true, estimatedEndTime, step, totalSteps, serverTime }` (ISO-8601 hợp lệ), không chứa `bypassSecret`/`bypassIps`. |
| **TC-17** | Status API | `GET /_maintenance/status` khi `MAINTENANCE_MODE="false"` | Trả HTTP **`200`**, JSON có `maintenance: false` (không bị chuyển xuống origin). |
| **TC-18** | Bypass Guard | `BYPASS_SECRET=""` (hoặc `"   "`), gửi `?maintenance_bypass=`, header `X-Maintenance-Bypass: `, hoặc cookie rỗng | **Tuyệt đối không bypass**, trả `503`. |
| **TC-19** | Bypass Query | `GET /login?maintenance_bypass=<valid>&next=/app` | Trả `302` tới `Location: /login?next=/app` (đã xóa `maintenance_bypass`), `Set-Cookie` có `wb_maintenance_bypass=<derived-token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600` (token **không** chứa raw secret), kèm `Referrer-Policy: no-referrer` và `Cache-Control: no-store...`. |
| **TC-20** | Bypass Query Fail | `GET /login?maintenance_bypass=wrong-secret` | **Không redirect** (chống loop), trả thẳng `503`, không có `Set-Cookie`. |
| **TC-21** | Bypass Cookie & Header | (a) Request kèm cookie thu được từ `TC-19`; (b) Request kèm `X-Maintenance-Bypass: <valid>`; (c) Cookie sai hoặc header sai | (a) & (b) Pass-through tới origin; (c) Trả `503`. |
| **TC-22** | Bypass IP | `BYPASS_IPS="203.0.113.10, 2001:db8::1"`: (a) `CF-Connecting-IP: 203.0.113.10`; (b) chỉ gửi `X-Forwarded-For: 203.0.113.10` không có `CF-Connecting-IP` | (a) Pass-through tới origin; (b) **Bị chặn `503`** (chống giả mạo IP). |
| **TC-23** | Open Redirect Guard | `GET //evil.com/login?maintenance_bypass=<valid>` | `Location` được chuẩn hóa an toàn cùng origin (không bắt đầu bằng `//evil.com`), không chuyển hướng sang domain ngoài. |
| **TC-24** | XSS Escaping | Cấu hình động chứa `APP_NAME='<script>alert(1)</script>'`, `MESSAGE_VI='</script><img src=x onerror=alert(1)>'`, `SUPPORT_EMAIL='" onmouseover="alert(1)'` | HTML output escape hoàn toàn mọi thẻ `<script>`, `<img`, thuộc tính quote; `<script id="maintenance-config">` không chứa chuỗi `</script>` raw. |
| **TC-25** | URL Sanitization | `STATUS_URL="javascript:alert(1)"` và `STATUS_URL="https://status.writebuddy.vn"` | `javascript:alert(1)` bị loại bỏ hoàn toàn khỏi HTML; `https://status.writebuddy.vn` được render hợp lệ với `rel="noopener noreferrer"`. |
| **TC-26** | Template Sync | Chạy `npm run check:sync` | Exit code `0`; `public/maintenance.html` khớp byte-for-byte với `renderMaintenanceHtml(DEFAULT_TEMPLATE_CONFIG, { nonce: null })`. |
| **TC-27** | Static Audit | Quét `public/maintenance.html` tìm external URLs, inline event handlers, inline `style=` | 0 vi phạm; bắt đầu bằng `<!DOCTYPE html>`; kích thước gọn nhẹ (< 60 KB). |
| **TC-28** | Overtime UX | Kiểm tra logic hàm tính countdown khi `estimatedEndTime` đã qua (`now > end`) hoặc `null` | Không hiển thị số âm / `NaN`; chuyển trạng thái thông điệp quá giờ dự kiến hoặc ẩn bộ đếm. |
| **TC-29** | Offline `file://` | Kiểm tra nhánh xử lý `location.protocol === "file:"` và lỗi `fetch` trong inline script | Không throw unhandled rejection; hiển thị phản hồi rõ ràng rằng đang ở chế độ xem trước tĩnh. |
| **TC-30** | Nginx Conf | Rà soát `nginx/maintenance.conf.example` | Có `maintenance.flag`, `geo` bypass IP, `location = /_maintenance/status` trả `200` JSON, `/api/` trả `503` JSON, `error_page 503 @maintenance`, và **mọi** `add_header` đều có `always`. *(Chạy `nginx -t` trên máy có Nginx ở pha triển khai).* |

---

## 7. Tiêu chí hoàn thành (Definition of Done)

Kế hoạch này được xem là hoàn tất khi toàn bộ các pha sau đạt tiêu chí đo lường được tại `/data/projects/writebuddy-maintenance-page`:
1. **Phase 1 (`Fullstack Dev`):** Toàn bộ 8 file code/config/test trong `maintenance-page/` được tạo đúng quyền sở hữu, tích hợp giao diện từ `plans/design-spec.md`, và `npm run verify` + static HTML audit thoát mã `0` với 100% test case `TC-01` → `TC-30` đạt.
2. **Phase 2 (`Docs Manager` + `Tester` + `Code Reviewer`):**
   - `maintenance-page/README.md` và `maintenance-page/MIGRATION-RUNBOOK.md` hoàn thiện, khớp chính xác tên biến môi trường, khóa KV, header và lệnh thực thi.
   - `Tester` chạy độc lập toàn bộ lệnh xác minh mục 6.1 và lưu báo cáo tại `plans/reports/qa-report.md`.
   - `Code Reviewer` rà soát bảo mật (XSS, timing attack, secret leak, cache poisoning, open redirect, Nginx `always`) và lưu báo cáo tại `plans/reports/code-review-report.md`.
