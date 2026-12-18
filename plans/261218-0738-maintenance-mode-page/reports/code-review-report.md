---
title: "Staff-Level Security & Code Review Report — Maintenance Mode Page (VPS → Cloudflare Migration)"
branch: "feat/maintenance-mode-page"
base_commit: "fda077f (origin/develop)"
plan_ref: "plans/261218-0738-maintenance-mode-page/plan.md"
reviewer: "Code Reviewer (WriteBuddy)"
date: "2026-12-18"
review_pass: "Pass 2 (Post-Rework Verification)"
verdict: "APPROVE"
---

# Báo cáo Security & Code Review độc lập (Phase 2B — Pass 2 Re-Review)

- **Phán quyết cuối (Final Verdict):** **`APPROVE`**
- **Tổng hợp trạng thái sau rework:** `0 Critical (P0)` · `0 High (P1)` còn mở (`4/4` đã khắc phục) · `0 Medium (P2)` còn mở (`3/3` đã khắc phục) · `0 Low (P3)` còn mở (`2/2` đã khắc phục) · **`0` lỗi bảo mật/logic mới phát sinh**
- **Phạm vi rà soát Pass 2:** Đọc trực tiếp toàn bộ file chỉnh sửa/mới ở Part A (`apps/web`: `maintenance-gate.tsx`, `maintenance-config.ts`, `maintenance-recovery.ts`, `maintenance-page.tsx`, `routes/maintenance.tsx`, `index.html`, `src/main.tsx`, `.env.example`, `test/maintenance-*.test.ts(x)`) và Part B (`deploy/maintenance`: `src/security.js`, `src/http-headers.js`, `src/worker.js`, `src/config.js`, `src/template.js`, `src/template-client-script.js`, `Caddyfile.maintenance.example`, `public/maintenance.html`, `tests/*.test.mjs`).
- **Ràng buộc sở hữu file:** Chỉ cập nhật duy nhất file báo cáo này; tuyệt đối không sửa bất kỳ file mã nguồn, test hay tài liệu nào khác trong repo.

---

## 1. Bảng đối chiếu trạng thái từng Finding (Pass 1 → Pass 2)

| ID | Mức độ | Tóm tắt lỗi ở Pass 1 | Vị trí đã sửa & Bằng chứng xác minh | Trạng thái |
| :---: | :---: | :--- | :--- | :---: |
| **P1-01** | `High (P1)` | `MaintenanceGate` chạy `history.replaceState` & `sessionStorage` ngay trong render | `apps/web/src/app/maintenance-config.ts:6,126-165` tách `readMaintenanceBypass()` thuần + `applyMaintenanceBypassEffect()` kèm fallback `inMemoryBypassKey`; `apps/web/src/app/components/maintenance-gate.tsx:33-42` chốt trạng thái qua `useState(() => ...)` và chạy side-effect trong `useEffect`. Đã có test StrictMode double-read + `sessionStorage` throw (`maintenance-config.test.ts:144-174`, `maintenance-ui.test.tsx:80-126`). | **RESOLVED** |
| **P1-02** | `High (P1)` | Open redirect qua `\t`/`\n`/`\r` trong `sanitizeRelativeLoginUrl` (`LOGIN_URL`) | `deploy/maintenance/src/security.js:42-62` chặn `[\u0000-\u001f\u007f\\]`, parse qua `new URL(trimmed, 'https://writebuddy.invalid')` và kiểm tra `parsed.origin === 'https://writebuddy.invalid' && !parsed.pathname.startsWith('//')`. Kiểm chứng trực tiếp bằng Node + `template.test.mjs:9-31` với `/\t/evil.com`, `/\n/evil.com`, `/\r/evil.com`, `//evil.com`, `/\evil.com` → tất cả trả `/sign-in`. | **RESOLVED** |
| **P1-03** | `High (P1)` | `worker.js` chặn `OPTIONS` preflight trước `scope === 'login'` và `BYPASS_IPS` | `deploy/maintenance/src/worker.js:131-142` đánh giá `isBypassIpAllowed()` và `config.scope === 'login' && !matchesLoginPaths(...)` **trước** `method === 'OPTIONS'`, vẫn giữ `OPTIONS` trước token bypass (`query`/`cookie`/`header`). Tách `deploy/maintenance/src/http-headers.js` (`67` LOC), giảm `worker.js` xuống `156` LOC. Đã phủ test `worker.test.mjs:140-156`. | **RESOLVED** |
| **P1-04** | `High (P1)` | `?maintenance_bypass=` rò rỉ sang GA4 & FB Pixel; thiếu cảnh báo trust boundary `VITE_MAINTENANCE_BYPASS_KEY` | `apps/web/index.html:27-35` (và bản build `apps/web/dist/index.html`) xóa `maintenance_bypass` khỏi `URLSearchParams` trước `gtag('event', 'page_view', ...)`; `apps/web/src/main.tsx:45-48` bỏ qua `fbq('track', 'PageView')` khi có `maintenance_bypass`; `apps/web/.env.example:19-22` bổ sung cảnh báo rõ `VITE_*` lộ plaintext trong JS bundle, tuyệt đối không dùng chung giá trị với Worker `BYPASS_SECRET`. | **RESOLVED** |
| **P2-01** | `Medium (P2)` | `/maintenance` hardcode `isBuildLocked={false}`; `requireNewBundle` fail-open khi `currentBundleSrc` null | `apps/web/src/routes/maintenance.tsx:22` truyền `isBuildLocked={envConfig.enabled}`; `apps/web/src/app/maintenance-recovery.ts:35-59,127-147` bổ sung `pickPreferredBundleSrc()` ưu tiên `/assets/` và fail-closed (`if (!currentSrc) return { status: 'still_maintenance' }`). Đã phủ test `maintenance-api-detection.test.ts:118-177`. | **RESOLVED** |
| **P2-02** | `Medium (P2)` | Caddy v2 nested matchers (`< 2.8`), `remote_ip` sau Cloudflare Proxy, khối `writebuddy.io.vn` thiếu `/_maintenance/status` & security headers | `deploy/maintenance/Caddyfile.maintenance.example:12-142` đưa toàn bộ `@flag_exists`, `@preflight` (và `@web_flag_exists`, `@web_maint`) lên cấp site block; bọc `reverse_proxy 127.0.0.1:9001` trong `handle { ... }`; bổ sung chú thích `remote_ip` vs `client_ip` + `trusted_proxies`; đồng bộ 5 khóa `/_maintenance/status`; bổ sung `handle /_maintenance/status` + đầy đủ security headers cho khối mẫu `writebuddy.io.vn`. | **RESOLVED** |
| **P2-03** | `Medium (P2)` | Rò rỉ/đóng băng timer ở `template-client-script.js`; thiếu ref chống double-click, unmount abort & khôi phục `document.title` ở `maintenance-page.tsx` | `deploy/maintenance/src/template-client-script.js:89,105-117` thêm `stopTimer()` gọi ở cả 3 nhánh `restored`/`no-eta`/`overrun` và khởi động `setInterval(updateEta, 1000)` khi `countdown` mà `!timer`; `apps/web/src/app/components/maintenance-page.tsx:52-80,99-120` thêm `inFlightRef`, `mountedRef`, `abortRef` (nối vào `signal` của `checkMaintenanceRecovery`) và khôi phục `prevTitleRef.current` khi unmount. | **RESOLVED** |
| **P3-01** | `Low (P3)` | `template.js` hardcode text SSR tiếng Việt kể cả khi `DEFAULT_LANG="en"` | `deploy/maintenance/src/template.js:43-168` dùng `dict = I18N_DICTIONARY[defaultLang]` và `DEFAULT_MESSAGE_EN`/`DEFAULT_MESSAGE_VI` cho toàn bộ SSR (`<title>`, `<h1>`, stepper, button, `<noscript>`). Đã phủ test `template.test.mjs:42-48`. | **RESOLVED** |
| **P3-02** | `Low (P3)` | So sánh `CF-Connecting-IP` phân biệt hoa/thường cho IPv6; `worker.js` chạm ngưỡng `199/200` LOC | `deploy/maintenance/src/config.js:150-152` và `worker.js:41-44` chuẩn hóa `.toLowerCase()` cho cả `bypassIps` và `CF-Connecting-IP` (đã phủ test IPv6 `2001:DB8::1` ↔ `2001:db8::1` ở `worker.test.mjs:171,190`); tách `http-headers.js` giảm `worker.js` còn `156` LOC. | **RESOLVED** |

---

## 2. Xác minh độc lập Pass 2 & Hạng mục chưa thể xác minh tại local

| Kiểm tra | Lệnh thực thi | Kết quả (Pass 2) |
| :--- | :--- | :--- |
| TypeScript check (`apps/web`) | `pnpm --filter @writebuddy/web typecheck` | **PASS** (exit 0) |
| Unit tests (`apps/web`) | `pnpm --filter @writebuddy/web test` | **PASS** — **`288/288`** tests pass (`84` suites, `0` fail, bao gồm toàn bộ test mới cho `P1-01..04`, `P2-01` & `product-device-guard.test.ts`) |
| Edge / Cutover Kit verify | `cd deploy/maintenance && npm run verify` | **PASS** — `check:sync` khớp byte-for-byte (`32,389` bytes) + **`14/14`** tests pass (`2` suites, `0` fail) |
| Static HTML CSP/Offline audit | Script audit mục 6.1 trên `deploy/maintenance/public/maintenance.html` | **PASS** — `32,389` bytes (`<= 60 KB`), bắt đầu bằng `<!DOCTYPE html>`, `0` external URL, `0` inline `style=`/`on*=`, `0` fake email |
| Open-redirect regression PoC | `node --input-type=module` gọi trực tiếp `sanitizeRelativeLoginUrl` với 7 vector độc hại + 1 vector hợp lệ | **PASS** — chặn 100% `/\t/evil.com`, `/\n/evil.com`, `/\r/evil.com`, `//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:alert(1)` |
| Hygiene & Scope audit | `git status -s` trên `package.json`, `pnpm-lock.yaml`, `apps/web/package.json`, `apps/api/` | **PASS** — `0` gói npm mới, không đụng file ngoài phạm vi (`apps/web/index.html` và `apps/web/src/main.tsx` được sửa tối thiểu cho `P1-04`, đã phản ánh vào `apps/web/dist/index.html`) |

**Hạng mục còn lại chưa thể xác minh tại máy local (chuyển sang bước Ops pre-cutover):**
- `sudo caddy validate --config /etc/caddy/Caddyfile` trực tiếp trên VPS `116.118.9.81` (`caddy` binary không cài trên môi trường review). Về mặt cú pháp tĩnh đối chiếu mã nguồn upstream Caddy v2, toàn bộ matcher đã hoisted ở site block level nên tương thích Caddy v2.0–2.10+.
- Không chạy lại `pnpm --filter @writebuddy/web build` trong pha review chỉ-đọc để giữ nguyên cây thư mục (đã kiểm tra trực tiếp `apps/web/dist/index.html` đã được build lại với snippet xóa `maintenance_bypass`).

---

## 3. Kiểm tra giới hạn mô-đun hóa (`< 200` LOC) sau rework

Toàn bộ **25/25** file code, test và cấu hình mới đều đạt `< 200` LOC và tuân thủ đặt tên `kebab-case`:

| File | LOC | Đạt `< 200` |
| :--- | :---: | :---: |
| `apps/web/src/app/maintenance-config.ts` | 196 | PASS |
| `apps/web/src/app/maintenance-recovery.ts` | 150 | PASS |
| `apps/web/src/app/maintenance-store.ts` | 65 | PASS |
| `apps/web/src/app/components/maintenance-eta-card.tsx` | 78 | PASS |
| `apps/web/src/app/components/maintenance-gate.tsx` | 61 | PASS |
| `apps/web/src/app/components/maintenance-hero-svg.tsx` | 174 | PASS |
| `apps/web/src/app/components/maintenance-page.tsx` | 190 | PASS |
| `apps/web/src/app/components/maintenance-stepper.tsx` | 119 | PASS |
| `apps/web/src/routes/maintenance.tsx` | 26 | PASS |
| `apps/web/test/maintenance-api-detection.test.ts` | 178 | PASS |
| `apps/web/test/maintenance-config.test.ts` | 175 | PASS |
| `apps/web/test/maintenance-ui.test.tsx` | 158 | PASS |
| `deploy/maintenance/src/config.js` | 192 | PASS |
| `deploy/maintenance/src/http-headers.js` *(mới tách)* | 67 | PASS |
| `deploy/maintenance/src/security.js` | 138 | PASS |
| `deploy/maintenance/src/template-client-script.js` | 183 | PASS |
| `deploy/maintenance/src/template-styles.js` | 195 | PASS |
| `deploy/maintenance/src/template.js` | 172 | PASS |
| `deploy/maintenance/src/worker.js` | 156 | PASS |
| `deploy/maintenance/scripts/build-html.mjs` | 47 | PASS |
| `deploy/maintenance/tests/template.test.mjs` | 95 | PASS |
| `deploy/maintenance/tests/worker.test.mjs` | 193 | PASS |
| `deploy/maintenance/Caddyfile.maintenance.example` | 142 | PASS |
| `deploy/maintenance/wrangler.toml` | 34 | PASS |
| `deploy/maintenance/package.json` | 12 | PASS |

---

## 4. Đánh giá tổng thể 7 hạng mục checklist sau rework

1. **API 503 Guard (`apps/web/src/app/api-client.ts`):** **PASS** — Không thay đổi, giữ nguyên cơ chế chữ ký tường minh + `res.clone()`, 0 false-positive với Task 2 sample-essay / Task 1 visual 503.
2. **Anti-bounce-loop & Recovery (`maintenance-recovery.ts`, `maintenance-page.tsx`, `maintenance-gate.tsx`, `routes/maintenance.tsx`):** **PASS** — `isBuildLocked={envConfig.enabled}`, fail-closed khi `!currentSrc`, ưu tiên bundle `/assets/`, `inFlightRef` + external `AbortSignal` + khôi phục `document.title`, không còn side-effect trong render.
3. **Route wiring & Auth safety (`apps/web/src/routes/*.tsx`):** **PASS** — 0 redirect loop, giữ mở `/`, `/terms`, `/privacy` cho khách, `/maintenance` luôn mở preview được.
4. **Bypass & Edge Security (`maintenance-config.ts`, `security.js`, `http-headers.js`, `worker.js`, `config.js`, `index.html`, `main.tsx`, `.env.example`):** **PASS** — Chặn open redirect control-char, thứ tự `OPTIONS` đúng cho `scope: "login"` & IP allowlist (hỗ trợ IPv6 case-insensitive), lọc `maintenance_bypass` khỏi GA4/FB Pixel và có cảnh báo tách biệt khóa client/Worker.
5. **XSS, CSP & Static HTML (`template*.js`, `public/maintenance.html`):** **PASS** — Escape HTML/JSON đầy đủ, CSP nonce khớp, SSR đúng ngôn ngữ `vi`/`en` (kể cả `<noscript>`), vòng đời `setInterval` sạch, 0 external URL / inline style / fake email.
6. **CORS & Caddy v2 (`http-headers.js`, `worker.js`, `Caddyfile.maintenance.example`):** **PASS** — Đủ `Access-Control-Expose-Headers: X-WriteBuddy-Maintenance, Retry-After`, `Access-Control-Allow-Credentials: true`, `Cache-Control: no-store`, Caddy v2 matcher hoisted tương thích mọi phiên bản v2.x, có hướng dẫn `client_ip`/`trusted_proxies` sau Cloudflare Proxy.
7. **Modularization & Hygiene:** **PASS** — 25/25 file mới `< 200` LOC, `kebab-case`, 0 gói npm mới, không phát sinh regression.

---

```text
Status: DONE
Summary: Pass 2 re-review completed on feat/maintenance-mode-page; all 4 P1, 3 P2, and 2 P3 findings are verified RESOLVED with 0 new defects, 288/288 web tests + 14/14 maintenance tests + typecheck + static HTML audit + <200 LOC all passing. Final verdict: APPROVE.
Concerns/Blockers: Live `caddy validate` on VPS 116.118.9.81 remains an Ops pre-cutover check because caddy binary is not installed in the local review environment.
```
