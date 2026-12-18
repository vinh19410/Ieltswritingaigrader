---
title: "QA Gate Report — Maintenance Mode Page (Phase 2A — Post-Rework Verification)"
branch: feat/maintenance-mode-page
repo: /data/projects/Ieltswritingaigrader
plan: plans/261218-0738-maintenance-mode-page/plan.md
tester: "Tester (WriteBuddy)"
date: 2026-12-18
revision: 2
verdict: PASS
---

# Báo cáo Kiểm thử Độc lập (QA Gate — Post-Rework Verification)

- **Nhánh kiểm thử:** `feat/maintenance-mode-page`
- **Kế hoạch đối chiếu:** `plans/261218-0738-maintenance-mode-page/plan.md`
- **Kết luận tổng thể:** **`PASS`** (0 lỗi P0, 0 lỗi P1, 0 lỗi P2 — toàn bộ 4 P1, 3 P2, 2 P3 và 2 ghi chú độ phủ QA trước đều đã được sửa và phủ regression test đạt 100%)

---

## 1. Tóm tắt kết quả xác minh bắt buộc (Mục 6.1 — Post-Rework)

| # | Hạng mục kiểm tra | Lệnh thực thi | Kết quả | Bằng chứng thực tế |
| :-: | :--- | :--- | :-: | :--- |
| 1 | Web production build + routeTree regen | `pnpm --filter @writebuddy/web build` | **PASS** | Exit `0`, `3268 modules transformed`, `built in 15.37s` |
| 2 | Web TypeScript check | `pnpm --filter @writebuddy/web typecheck` | **PASS** | Exit `0`, 0 lỗi kiểu |
| 3 | Web unit tests (`WEB-01..12` + `P1-01`/`P1-04`/`P2-01` + legacy) | `pnpm --filter @writebuddy/web test` | **PASS** | Exit `0`, **288/288 pass** (`84 suites`, `0 fail`, `11794ms`, tăng +2 regression tests mới) |
| 4 | Edge / Cutover Kit verify (`check:sync` + `EDGE-01..19` + `P1-02`/`P1-03`/`P2-02`/`P2-03`/`P3-01`/`P3-02`) | `cd deploy/maintenance && npm run verify` | **PASS** | Exit `0`, sync `32389 bytes`, **14/14 tests pass** (`2 suites`, `0 fail`) |
| 5 | Static HTML CSP / offline audit | Audit script mục 6.1 trên `deploy/maintenance/public/maintenance.html` | **PASS** | Exit `0`, `32389 bytes` (`< 60 KB`), `<!DOCTYPE html>` byte 0, 0 external URL ngoài `xmlns`, 0 `style=`/`on*=` |
| 6 | Giới hạn mô-đun `< 200` LOC & lockfile sạch | `wc -l` mọi file mới (gồm `http-headers.js`) + `git diff pnpm-lock.yaml` | **PASS** | Tất cả 23 file mới đều `< 200` LOC (lớn nhất `maintenance-config.ts`: `196` dòng; `http-headers.js`: `67` dòng; `worker.js`: `156` dòng); `git diff pnpm-lock.yaml` = `0 bytes`; `git diff package.json` = `0 bytes` |

---

## 2. Trích xuất bằng chứng lệnh chạy thực tế

### 2.1. Web Build, Typecheck & Unit Tests (`apps/web`)
```text
$ cd /data/projects/Ieltswritingaigrader
$ pnpm --filter @writebuddy/web build && pnpm --filter @writebuddy/web typecheck && pnpm --filter @writebuddy/web test

✓ 3268 modules transformed.
✓ built in 15.37s
---BUILD_OK---
$ tsc --noEmit -p tsconfig.json
---TYPECHECK_OK---

▶ maintenance API detection & recovery
  ✔ WEB-06: ignores ordinary Task 2 business 503 without maintenance header/flag and preserves body stream (62.299391ms)
  ✔ WEB-07: returns null without throwing for 200, 401, 500, 502, and non-flagged 503 HTML (1.140279ms)
  ✔ WEB-08: detects 503 by header or JSON maintenance flag, activates store, and clears cleanly (1.858686ms)
  ✔ WEB-09: checks recovery across healthy, disconnected mongo, 503, network error, and external abort (4.387904ms)
  ✔ P2-01 & QA Note #1: locked-bundle anti-bounce prefers /assets/, fails closed on null/503/network error, restores on new bundle (2.965904ms)
✔ maintenance API detection & recovery (74.626029ms)

▶ maintenance-config
  ✔ WEB-01: parses defaults and sanitizes invalid inputs without fake email (1.494677ms)
  ✔ WEB-02: computes countdown for 1h05m09s and >99h durations (1.587616ms)
  ✔ WEB-03: handles null, empty, invalid, and overrun timestamps without negatives or NaN (0.511928ms)
  ✔ WEB-04: rejects bypass when bypassKey is empty or whitespace (0.397424ms)
  ✔ WEB-05: activates bypass from query param, strips URL, persists session, and clears cleanly (0.774047ms)
  ✔ P1-01: readMaintenanceBypass is pure (no render side-effects) and survives StrictMode double-read with throwing sessionStorage (0.557192ms)
✔ maintenance-config (7.05686ms)

▶ Maintenance UI & route wiring
  ✔ WEB-10: renders VI/EN maintenance page, logo, hero SVG, 4 steps, ETA modes, and optional support block (171.58735ms)
  ✔ WEB-11 & P1-01: MaintenanceGate blocks/allows children and executes zero side-effects during render (18.278353ms)
  ✔ WEB-12, P1-04 & P2-01: verifies route wiring, analytics bypass scrubbing, and /maintenance isBuildLocked (1.064249ms)
✔ Maintenance UI & route wiring (199.509592ms)

▶ getProductDeviceGuardState
  ✔ blocks phone-sized coarse pointer devices (1.012784ms)
  ✔ asks portrait tablets to rotate (0.39476ms)
  ✔ supports iPad Air landscape dimensions (0.244317ms)
  ✔ does not block narrow fine-pointer desktop windows (0.22636ms)
  ✔ wraps only product route groups with the guard (4.277645ms)
✔ getProductDeviceGuardState (11.605227ms)

ℹ tests 288
ℹ suites 84
ℹ pass 288
ℹ fail 0
ℹ duration_ms 11794.196268
```

### 2.2. Edge / Cutover Kit (`deploy/maintenance`) & Static HTML Audit
```text
$ cd /data/projects/Ieltswritingaigrader/deploy/maintenance && npm run verify

> writebuddy-maintenance@1.0.0 check:sync
> node scripts/build-html.mjs --check
Template sync check PASSED (32389 bytes).

> writebuddy-maintenance@1.0.0 test
> node --test tests/*.test.mjs

▶ Maintenance HTML Template & Caddyfile (EDGE-16..EDGE-19 + P1-02 + P2-02 + P3-01)
  ✔ EDGE-16 & P1-02: escapes HTML/script XSS, strips unsafe URL schemes, and blocks control-char open redirects (2.403979ms)
  ✔ EDGE-17 & P3-01: uses WriteBuddy #6366F1 W logo, has no fake email, and renders SSR EN when defaultLang=en (2.97562ms)
  ✔ EDGE-18 & P2-03: static public/maintenance.html matches generator, passes CSP/offline audit, and manages timer lifecycle (1.944892ms)
  ✔ EDGE-19 & P2-02: Caddyfile.maintenance.example hoists matchers for Caddy v2.0+ and includes all required directives (0.492806ms)
✔ Maintenance HTML Template & Caddyfile (EDGE-16..EDGE-19 + P1-02 + P2-02 + P3-01) (9.521274ms)

▶ Cloudflare Maintenance Worker (EDGE-01..EDGE-15 + P1-03 + P3-02)
  ✔ EDGE-01: passes through to origin when MAINTENANCE_MODE=false (49.966425ms)
  ✔ EDGE-02: overlays KV config over env vars (3.322577ms)
  ✔ EDGE-03: handles corrupt/throwing/undefined KV safely without 500 (8.927276ms)
  ✔ EDGE-04: ignores bypassSecret inside KV (1.109003ms)
  ✔ EDGE-05: enforces login scope with percent-decoding and path boundaries (5.333108ms)
  ✔ EDGE-06: serves GET/HEAD /_maintenance/status with exact 5 keys and no-store (3.209255ms)
  ✔ EDGE-07 & EDGE-08: negotiates JSON/HTML/HEAD and sets mandatory anti-cache & security headers (5.103358ms)
  ✔ EDGE-09: computes Retry-After clamped to [60, 86400] with 300 fallback (0.473655ms)
  ✔ EDGE-10, EDGE-11 & P1-03: CORS preflight passes through for non-login scope & BYPASS_IPS, intercepts in-scope (2.831152ms)
  ✔ EDGE-12..EDGE-15, P3-02 & QA Note #2: enforces empty-secret guards, bypass flow, open-redirect & IPv6 case-insensitivity (22.312388ms)
✔ Cloudflare Maintenance Worker (EDGE-01..EDGE-15 + P1-03 + P3-02) (105.672173ms)

ℹ tests 14
ℹ suites 2
ℹ pass 14
ℹ fail 0
ℹ duration_ms 248.009223

# Static HTML Audit (mục 6.1)
Static HTML audit PASSED (32389 bytes)
```

### 2.3. Kiểm tra giới hạn số dòng (`< 200` LOC) & Lockfile
```text
$ wc -l apps/web/src/app/maintenance-*.ts apps/web/src/app/components/maintenance-*.tsx \
  apps/web/src/routes/maintenance.tsx apps/web/test/maintenance-*.ts* \
  deploy/maintenance/src/*.js deploy/maintenance/scripts/build-html.mjs \
  deploy/maintenance/tests/*.mjs deploy/maintenance/Caddyfile.maintenance.example

   196 apps/web/src/app/maintenance-config.ts
   150 apps/web/src/app/maintenance-recovery.ts
    65 apps/web/src/app/maintenance-store.ts
    78 apps/web/src/app/components/maintenance-eta-card.tsx
    61 apps/web/src/app/components/maintenance-gate.tsx
   174 apps/web/src/app/components/maintenance-hero-svg.tsx
   190 apps/web/src/app/components/maintenance-page.tsx
   119 apps/web/src/app/components/maintenance-stepper.tsx
    26 apps/web/src/routes/maintenance.tsx
   178 apps/web/test/maintenance-api-detection.test.ts
   175 apps/web/test/maintenance-config.test.ts
   158 apps/web/test/maintenance-ui.test.tsx
   192 deploy/maintenance/src/config.js
    67 deploy/maintenance/src/http-headers.js
   138 deploy/maintenance/src/security.js
   183 deploy/maintenance/src/template-client-script.js
   195 deploy/maintenance/src/template-styles.js
   172 deploy/maintenance/src/template.js
   156 deploy/maintenance/src/worker.js
    47 deploy/maintenance/scripts/build-html.mjs
    95 deploy/maintenance/tests/template.test.mjs
   193 deploy/maintenance/tests/worker.test.mjs
   142 deploy/maintenance/Caddyfile.maintenance.example
  3150 total

$ git diff pnpm-lock.yaml | wc -c  # -> 0
$ git diff package.json | wc -c    # -> 0
```

---

## 3. Đối chiếu trực tiếp các Regression Tests mới sau Rework

| Hạng mục | Triển khai thực tế đã xác minh | Regression Test đã đối chiếu | Kết quả |
| :--- | :--- | :--- | :-: |
| **`P1-01` (Throwing `sessionStorage` + StrictMode pure render)** | `maintenance-gate.tsx:33-42` tách đọc thuần `readMaintenanceBypass()` trong `useState` initializer và chạy side-effect `applyMaintenanceBypassEffect()` trong `useEffect`. | `apps/web/test/maintenance-config.test.ts:144-174` (`P1-01`) xác nhận 2 lần đọc StrictMode không gọi `setItem`/`replaceState` với `throwingStorage` (`QuotaExceededError`), sau đó `applyMaintenanceBypassEffect()` nuốt lỗi an toàn và xóa query param. `apps/web/test/maintenance-ui.test.tsx:104-125` (`WEB-11 & P1-01`) xác nhận render SSR 2 lần với `throwing sessionStorage` không mutate state/history. | **PASS** |
| **`P1-02` (Control-char open redirects `/\t/evil.com`, `/\n/evil.com`)** | `deploy/maintenance/src/security.js:42-62` (`sanitizeRelativeLoginUrl`) chặn regex `/[\u0000-\u001f\u007f\\]/`, kiểm tra `new URL(trimmed, 'https://writebuddy.invalid')` khớp origin và không bắt đầu bằng `//`. | `deploy/maintenance/tests/template.test.mjs:9-31` (`EDGE-16 & P1-02`) test trực tiếp `/\t/evil.com`, `/\n/evil.com`, `/\r/evil.com`, `//evil.com/login`, `/\evil.com/login` → đều fallback `/sign-in` cả ở unit và trong HTML output `href="/sign-in"`. | **PASS** |
| **`P1-03` (`OPTIONS` under `scope=login` & `BYPASS_IPS`)** | `deploy/maintenance/src/worker.js:131-142` kiểm tra `isBypassIpAllowed()` (chỉ đọc `CF-Connecting-IP`) và `config.scope === 'login' && !matchesLoginPaths(...)` **trước** nhánh chặn `method === 'OPTIONS'`. | `deploy/maintenance/tests/worker.test.mjs:140-156` (`EDGE-10, EDGE-11 & P1-03`) xác nhận `OPTIONS /questions` dưới `MAINTENANCE_SCOPE=login` và `OPTIONS /quota` từ `CF-Connecting-IP` trong `BYPASS_IPS` đều pass-through về origin (`200`, `origin:OPTIONS:...`). | **PASS** |
| **`P2-01` & QA Note #1 (`currentBundleSrc: null`, `GET /` 503/throw, `/assets/` priority)** | `apps/web/src/app/maintenance-recovery.ts:35-59,127-147` ưu tiên script chứa `/assets/`, fail-closed trả `still_maintenance` ngay khi `!currentSrc`, `GET /` trả `!ok` / header bảo trì, hoặc throw network error. | `apps/web/test/maintenance-api-detection.test.ts:118-177` (`P2-01 & QA Note #1`) kiểm chứng đủ: chọn `/assets/index-FRESH.js` trước script extension, `currentBundleSrc: null` → `still_maintenance`, same bundle → `still_maintenance`, `GET /` `503` → `still_maintenance`, `GET /` throw → `still_maintenance`, new bundle → `restored`. | **PASS** |
| **`EDGE-12` & QA Note #2 (Empty secret với query / cookie / header)** | `deploy/maintenance/src/security.js:89-109` & `worker.js:46-79` chặn tuyệt đối khi `BYPASS_SECRET` rỗng/khoảng trắng. | `deploy/maintenance/tests/worker.test.mjs:159-169` test `BYPASS_SECRET` `''` và `'   '` với cả 4 trường hợp: `?maintenance_bypass=`, `Cookie: wb_maintenance_bypass=`, `X-Maintenance-Bypass: ''`, và kết hợp cookie + header khoảng trắng → tất cả đều `503`. Đồng thời xác minh IPv6 không phân biệt hoa/thường (`2001:DB8::1` ↔ `2001:db8::1`). | **PASS** |
| **Caddyfile v2.0+ (`P2-02`) & Edge cases cốt lõi (`WEB-06`, `WEB-03`)** | `Caddyfile.maintenance.example:19-41` đã hoist toàn bộ `@allowed_origin`, `@flag_exists`, `@preflight`, `@maintenance_active` lên site level, có đủ CORS `Access-Control-Expose-Headers`, `Cache-Control: no-store`, `Permissions-Policy`, `503` JSON `"maintenance":true`, `/_maintenance/status`, ghi chú `trusted_proxies`. `WEB-06` (Task 2 503) & `WEB-03` (overrun countdown) giữ nguyên pass. | `EDGE-19 & P2-02` (`template.test.mjs:74-94`), `WEB-06` (`maintenance-api-detection.test.ts:12-23`), `WEB-03` (`maintenance-config.test.ts:72-80`). | **PASS** |

---

## 4. Phát hiện lỗi (P0 / P1 / P2)

- **P0 (Blocker):** Không có.
- **P1 (Major):** Không có.
- **P2 (Minor):** Không có (cả 2 ghi chú độ phủ P2 ở vòng QA trước đã được bổ sung regression test đầy đủ và xác minh đạt).

---

## 5. Phạm vi chưa xác minh trong môi trường QA cục bộ

- **Live `caddy validate` trên VPS `116.118.9.81`:** Không có Caddy binary và kết nối VPS trong môi trường kiểm thử cục bộ; cần Ops chạy `sudo caddy validate --config /etc/caddy/Caddyfile` trước khi reload (đúng theo mục `EDGE-19` trong `plan.md`).
- **Kiểm thử E2E trình duyệt thực với Cloudflare Worker / KV & Clerk live:** Đã kiểm chứng toàn bộ hợp đồng qua unit/SSR/Worker tests (`288` web tests + `14` edge tests); bước smoke-test thực tế thực hiện ở pha cutover T-24h qua `/maintenance` và Ops bypass.
