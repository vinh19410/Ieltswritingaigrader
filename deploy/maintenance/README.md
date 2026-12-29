# WriteBuddy Maintenance Worker & Fallback (`deploy/maintenance`)

Edge maintenance-mode layer for WriteBuddy during the VPS-to-Cloudflare migration. Provides a Cloudflare Worker (`src/worker.js`) with bilingual (VI/EN) HTML & JSON `503` responses, Ops bypass controls, a `/_maintenance/status` probe, and a static HTML fallback (`public/maintenance.html`) for Caddy on the VPS (`116.118.9.81`).

## Directory Structure & Relationship with `apps/web`

```text
deploy/maintenance/
├── Caddyfile.maintenance.example   # Caddy v2 VPS config (api.writebuddy.io.vn + optional web fallback)
├── package.json                    # Scripts: build, check:sync, test, verify
├── cloudflare.config.ts            # Cloudflare Worker config (name: writebuddy-maintenance)
├── public/
│   └── maintenance.html            # Generated static HTML fallback (do not edit manually)
├── scripts/
│   ├── build-html.mjs              # Generates & sync-checks public/maintenance.html from src/template.js
│   ├── vps-maintenance-ops.sh      # Local CI runner wrapper for SSH/SCP VPS maintenance actions
│   └── vps-remote-maintenance.sh   # Remote VPS script executed over SSH (preflight, stage, apply-caddy, status, enable, disable)
├── src/
│   ├── config.js                   # Env/KV config resolution, defaults, login-path matcher, Retry-After
│   ├── http-headers.js             # Anti-cache/security headers, CORS helpers, JSON/HTML negotiation, CSP builder
│   ├── security.js                 # Constant-time secret compare, domain-separated SHA-256 bypass cookie token, CSP nonce, sanitizers
│   ├── template.js                 # Bilingual HTML renderer (renderMaintenanceHtml)
│   ├── template-styles.js          # Inline CSS for self-contained offline/CSP-strict maintenance page
│   ├── template-client-script.js   # Client-side countdown, VI/EN toggle, and status polling script
│   └── worker.js                   # Cloudflare Worker entrypoint (handleMaintenanceRequest)
└── tests/
    ├── template.test.mjs           # EDGE-16..EDGE-19: XSS/CSP/static sync/Caddyfile tests
    ├── vps-remote.test.mjs         # Remote VPS script edge-case & fail-closed tests
    ├── vps-workflow.test.mjs       # VPS maintenance workflow, ops wrapper & remote script tests
    └── worker.test.mjs             # EDGE-01..EDGE-15: Worker routing, KV, CORS, bypass & header tests
```

### How It Integrates with `apps/web`

`apps/web` is a static Vite SPA deployed to Cloudflare Workers Static Assets (`apps/web/cloudflare.config.ts`, `name = "write-buddy"`, `assets.notFoundHandling = "404-page"` with the routes in `apps/web/public/_redirects`). Maintenance handling spans two layers:

1. **Edge / Gateway Layer (`deploy/maintenance`)**:
     - Intercepts requests at Cloudflare Edge (`src/worker.js`) or on the VPS via Caddy (`Caddyfile.maintenance.example`).
     - Returns `503` with `X-WriteBuddy-Maintenance: 1` and `Retry-After` (HTML for browser navigations, JSON for `api.writebuddy.io.vn`, `/api/*`, `Sec-Fetch-Dest: empty`, `Accept: application/json`, or non-`GET`/`HEAD` requests).
     - Serves `GET`/`HEAD /_maintenance/status` with HTTP `200` and `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`.
     - **CORS `OPTIONS` preflight behavior**: In `src/worker.js`, `BYPASS_IPS` (`CF-Connecting-IP`) and out-of-scope routes when `MAINTENANCE_SCOPE="login"` (routes outside `LOGIN_PATHS`) are passed through directly to origin **before** `OPTIONS` preflight interception; only in-scope blocked routes return `204` preflight responses from the Worker.
   - **Worker Route (`originFetch`) vs Workers Static Assets boundary**: `worker.js` passes non-blocked requests through using `originFetch(request)` (`fetch(request)`). This works for origin-backed hostnames such as `api.writebuddy.io.vn/*` (pointing to VPS Caddy), whereas `writebuddy.io.vn` is attached as a Custom Domain on Cloudflare Workers Static Assets (`apps/web/cloudflare.config.ts`, `name = "write-buddy"`). A separate Worker Route on `writebuddy.io.vn` using standard `fetch(request)` will not automatically invoke the `write-buddy` Worker (or may be bypassed by Custom Domain precedence). Use `VITE_MAINTENANCE_MODE` on the Workers Static Assets frontend, or configure a **Service Binding** to the `write-buddy` Worker if you want `deploy/maintenance` to intercept and proxy to it at the Edge.

2. **Web SPA Layer (`apps/web`)**:
   - **Build-time gate** (`apps/web/src/app/maintenance-config.ts`, `apps/web/src/app/components/maintenance-gate.tsx`): Reads `VITE_MAINTENANCE_*` variables from Vite env (`apps/web/.env.example`). Also exposes a preview route at `/maintenance` (`apps/web/src/routes/maintenance.tsx`).
   - **Runtime 503 detection** (`apps/web/src/app/api-client.ts`): `detectMaintenanceResponse()` only triggers `useMaintenanceStore.getState().activateRuntimeMaintenance()` on `503` responses that carry `X-WriteBuddy-Maintenance: 1` **or** a JSON body with `{"maintenance": true}`—preventing ordinary business/upstream `503` errors from triggering the maintenance screen.
   - **Auto-recovery** (`apps/web/src/app/maintenance-recovery.ts`): `checkMaintenanceRecovery()` polls `GET <VITE_API_URL>/health` and marks the app restored only when `res.ok` is true, `ok === true`, and `mongo === "connected"` (without maintenance headers/flags).

---

## Environment Variables & KV Config (`maintenance_config`)

Runtime configuration in `src/config.js` (`resolveConfig`) merges three layers in order:
`DEFAULT_CONFIG` → Worker env `[vars]` / secrets → Cloudflare KV (`MAINTENANCE_KV` key `maintenance_config`).

> **Important Security & Default Rules:**
> - `SUPPORT_EMAIL` defaults to `""` (empty string). No placeholder/fake email is rendered; when empty, the support email block is hidden.
> - **KV cannot override secrets**: `resolveConfig` calls `applyOverlay(fromEnv, parsed, false)` for KV, so `bypassSecret` and `bypassIps` inside `maintenance_config` in KV are **ignored**. Always set `BYPASS_SECRET` via `pnpm exec cf workers secrets update BYPASS_SECRET --worker writebuddy-maintenance --type secret_text --text "<secret>"` and `BYPASS_IPS` via Worker env/vars.

### Worker Env Vars & KV Keys

| Worker Env Var (`cloudflare.config.ts`) | KV JSON Key (`maintenance_config`) | Default (`DEFAULT_CONFIG`) | Description |
| --- | --- | --- | --- |
| `MAINTENANCE_MODE` | `maintenanceMode` | `false` (`"false"` in `cloudflare.config.ts`) | Enable (`"true"` / `"1"` / `true`) or disable maintenance |
| `MAINTENANCE_SCOPE` | `scope` | `"all"` | `"all"` (block all routes) or `"login"` (only `loginPaths`) |
| `APP_NAME` | `appName` | `"WriteBuddy"` | Display brand name (max 80 chars) |
| `DEFAULT_LANG` | `defaultLang` | `"vi"` | Default UI language: `"vi"` or `"en"` |
| `ESTIMATED_END_TIME` | `estimatedEndTime` | `null` (`""` in `cloudflare.config.ts`) | ISO-8601 UTC timestamp (e.g. `"2026-12-18T10:00:00Z"`), used for countdown and `Retry-After` (clamped `[60, 86400]`, fallback `300`) |
| `MAINTENANCE_STEP` | `step` | `2` (`"2"` in `cloudflare.config.ts`) | Active progress step, clamped `1..4` (`totalSteps` is fixed at `4`) |
| `MESSAGE_VI` | `messageVi` | `""` (uses `DEFAULT_MESSAGE_VI`) | Custom Vietnamese message (max 500 chars) |
| `MESSAGE_EN` | `messageEn` | `""` (uses `DEFAULT_MESSAGE_EN`) | Custom English message (max 500 chars) |
| `SUPPORT_EMAIL` | `supportEmail` | `""` | Validated email (max 254 chars); hidden when empty |
| `STATUS_URL` | `statusUrl` | `""` | Optional `http:` / `https:` status page link |
| `LOGIN_URL` | `loginUrl` | `"/sign-in"` | Relative login URL (sanitized) |
| `LOGIN_PATHS` | `loginPaths` | `DEFAULT_LOGIN_PATHS` (see below) | CSV string or JSON array of paths blocked when `scope = "login"` |
| `API_HOSTS` | `apiHosts` | `["api.writebuddy.io.vn"]` | CSV/array of hostnames that always receive JSON `503` |
| `CORS_ALLOW_ORIGINS` | `corsAllowOrigins` | `["https://writebuddy.io.vn", "https://app.writebuddy.vn"]` | Allowed `Origin` values for CORS preflight & `503` / status headers |
| `BYPASS_SECRET` | *(Ignored in KV)* | `""` | Shared secret for `?maintenance_bypass=` and `X-Maintenance-Bypass` (max 256 chars) |
| `BYPASS_IPS` | *(Ignored in KV)* | `[]` (`""` in `cloudflare.config.ts`) | CSV of client IPs matched against `CF-Connecting-IP` |

Default `DEFAULT_LOGIN_PATHS` matched when `scope: "login"`:
`/sign-in`, `/sign-up`, `/sso-callback`, `/login`, `/signin`, `/register`, `/forgot-password`, `/auth/*`, `/oauth/*`, `/api/auth/*`.

### `apps/web` Build-Time Variables (`apps/web/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_MAINTENANCE_MODE` | `false` | `"true"` locks auth/app routes at build time |
| `VITE_MAINTENANCE_END_TIME` | `""` | Optional ISO-8601 UTC end time for countdown |
| `VITE_MAINTENANCE_STEP` | `2` | Active migration step (`1..4`) |
| `VITE_MAINTENANCE_MESSAGE_VI` | `""` | Optional custom Vietnamese copy (max 500 chars) |
| `VITE_MAINTENANCE_MESSAGE_EN` | `""` | Optional custom English copy (max 500 chars) |
| `VITE_MAINTENANCE_SUPPORT_EMAIL` | `""` | Optional support email (hidden when blank) |
| `VITE_MAINTENANCE_SUPPORT_URL` | `""` | Optional `http:` / `https:` support URL |
| `VITE_MAINTENANCE_BYPASS_KEY` | `""` | Optional client-side Ops bypass key for `?maintenance_bypass=<key>` (empty never matches). **Trust boundary warning:** Vite embeds `VITE_*` values in plaintext in the public JS bundle — **NEVER reuse the Cloudflare Worker `BYPASS_SECRET` value here.** |

---

## Build, Sync Check & Test

Run all commands from `deploy/maintenance/`:

```bash
cd deploy/maintenance

# Regenerate public/maintenance.html from src/template.js
npm run build

# Verify public/maintenance.html matches src/template.js byte-for-byte
npm run check:sync

# Run all automated test suites in deploy/maintenance (worker, template & VPS workflow)
npm test

# Run both sync check and all automated test suites in deploy/maintenance (required before deploy)
npm run verify
```

### Previewing Locally

- **Static fallback HTML (`public/maintenance.html`)**:
  ```bash
  npx serve deploy/maintenance/public
  # Open http://localhost:3000/maintenance.html
  ```
- **`apps/web` `/maintenance` route**:
  ```bash
  pnpm --filter @writebuddy/web dev
  # Open http://localhost:5173/maintenance
  ```

---

## Deploying & Operating the Cloudflare Worker

### 1. Deploy Worker & Secret

```bash
cd deploy/maintenance

# Deploy Worker (uses cloudflare.config.ts)
pnpm exec cf deploy

# Set BYPASS_SECRET securely (never commit in cloudflare.config.ts or KV)
pnpm exec cf workers secrets update BYPASS_SECRET \
  --worker writebuddy-maintenance \
  --type secret_text \
  --text "<secret>"
```

### 2. Optional KV Setup for Instant Toggles

Create a KV namespace and uncomment `MAINTENANCE_KV` in `deploy/maintenance/cloudflare.config.ts`:

```bash
pnpm exec cf kv namespaces create --title MAINTENANCE_KV
# Add the returned id to deploy/maintenance/cloudflare.config.ts under env.MAINTENANCE_KV
pnpm exec cf deploy
```

> **KV Propagation Note:** Cloudflare KV is eventually consistent; config updates to `maintenance_config` can take up to ~60 seconds to propagate across all edge POPs.

### 3. Quick Toggle via KV or Env

**Via KV (no redeploy needed):** `cf` targets remote Cloudflare KV by default unless `--local` is passed.

```bash
# Enable login-only lock (Step 1)
pnpm exec cf kv keys put maintenance_config --namespace-id <KV_ID> \
  --body '{"maintenanceMode":true,"scope":"login","step":1,"estimatedEndTime":"2026-12-18T10:00:00Z"}'

# Switch to full maintenance (Step 2)
pnpm exec cf kv keys put maintenance_config --namespace-id <KV_ID> \
  --body '{"maintenanceMode":true,"scope":"all","step":2,"estimatedEndTime":"2026-12-18T10:00:00Z"}'

# Disable maintenance
pnpm exec cf kv keys put maintenance_config --namespace-id <KV_ID> \
  --body '{"maintenanceMode":false,"scope":"all","step":4,"estimatedEndTime":null}'
```

**Via `cloudflare.config.ts` `env` (if not using KV):** update `MAINTENANCE_MODE`, `MAINTENANCE_SCOPE`, `MAINTENANCE_STEP`, `ESTIMATED_END_TIME`, then run `pnpm exec cf deploy`.

---

## Caddy Fallback Setup on VPS (`116.118.9.81`)

`deploy/maintenance/Caddyfile.maintenance.example` uses hoisted site-level matchers (compatible with **Caddy v2.0–2.8+**) to serve `/_maintenance/status` and intercept API traffic with a `503` JSON payload whenever `/var/www/maintenance/maintenance.flag` exists. The optional commented `writebuddy.io.vn` block also includes `handle /_maintenance/status` and full security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

> **Ops IP Bypass Behind Cloudflare Proxy:**
> - **Direct VPS / DNS-only (grey cloud):** `not remote_ip 127.0.0.1 ::1 <OPS_IP>` matches the real client IP directly.
> - **Behind Cloudflare Proxy (orange cloud):** `remote_ip` sees Cloudflare Edge IPs instead of the real Ops IP. Configure global `servers { trusted_proxies static <cloudflare-cidrs> }` and use `not client_ip` instead of `not remote_ip`.

One-time preparation on the VPS:

```bash
sudo mkdir -p /var/www/maintenance
sudo cp deploy/maintenance/public/maintenance.html /var/www/maintenance/maintenance.html
# Merge deploy/maintenance/Caddyfile.maintenance.example into /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Instant toggle on VPS:

```bash
# Enable maintenance
sudo touch /var/www/maintenance/maintenance.flag

# Disable maintenance
sudo rm -f /var/www/maintenance/maintenance.flag
```

### Operating via GitHub Actions (`.github/workflows/vps-maintenance.yml`)

Once `.github/workflows/vps-maintenance.yml` is merged to `main`, operators can also run VPS maintenance checks and toggles manually (`workflow_dispatch`) on `ubuntu-latest` using existing repo secrets (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, and optional `DISCORD_WEBHOOK_URL`):

- **Optional input `vps_maintenance_dir`** (default `/var/www/maintenance`): absolute maintenance asset/flag directory on the VPS used across `preflight`, `stage`, `apply-caddy`, `status`, `enable`, and `disable`.
- `preflight` (empty `confirm_phrase`) — *READ-ONLY*: checks `user`/`sudo`, Caddy version, sanitized `/etc/caddy/Caddyfile` summary, `caddy validate` on live Caddyfile & `Caddyfile.maintenance.example`, and `/health`.
- `stage` (`confirm_phrase: STAGE`) — *T-24h safe*: uploads `maintenance.html` and `Caddyfile.maintenance.example` to `vps_maintenance_dir` (default `/var/www/maintenance`) with SHA-256 verification and `caddy validate`; never overwrites live `/etc/caddy/Caddyfile` or creates `maintenance.flag`.
- `apply-caddy` (`confirm_phrase: APPLY_CADDY` / `CONFIRM_PHRASE=APPLY_CADDY`) — *T-24h Caddy integration*: requires `stage` to have run first (`maintenance.html` must exist in `vps_maintenance_dir`), fails closed if `/etc/caddy/Caddyfile` is a symlink, creates a timestamped backup at `/etc/caddy/Caddyfile.bak.<YYYYMMDD-HHMMSS>.<pid>`, preserves the original `Caddyfile` permissions/mode, replaces only the `api.writebuddy.io.vn` site block (preserving `:80` and all other blocks, substituting the exact `vps_maintenance_dir`), runs `caddy validate` + `caddy adapt`, and reloads Caddy; automatically rolls back from the backup file if reload fails, supports idempotent re-runs, and never creates or touches `maintenance.flag`.
- `status` (empty `confirm_phrase`) — *READ-ONLY*: inspects `maintenance.flag`, `caddy`, `/health`, and `/_maintenance/status`.
- `enable` (`confirm_phrase: ENABLE_MAINTENANCE`) — *T-0*: fail-closed unless `maintenance.html` is staged in `vps_maintenance_dir` and `caddy adapt` confirms the live `/etc/caddy/Caddyfile` effective config references both `maintenance.flag` and `vps_maintenance_dir`, then creates `maintenance.flag`.
- `disable` (`confirm_phrase: DISABLE_MAINTENANCE`) — *T+0 / Rollback*: removes `maintenance.flag` from `vps_maintenance_dir` and re-checks `/health` and `/_maintenance/status`.

> **Safety boundary:** Run `preflight` → `stage` (`STAGE`) → `apply-caddy` (`APPLY_CADDY`) before `enable` (`ENABLE_MAINTENANCE`). `stage` never modifies `/etc/caddy/Caddyfile`, while `apply-caddy` only updates the `api.writebuddy.io.vn` block with timestamped backup, `caddy validate` + `caddy adapt`, automatic rollback on reload failure, and leaves `maintenance.flag` untouched.

Quick CLI example:
```bash
gh workflow run vps-maintenance.yml --ref main -f action=preflight
```

See [docs/cloudflare-migration-maintenance-runbook.md](../../docs/cloudflare-migration-maintenance-runbook.md) (Section 4) for the full runbook.

---

## Testing Ops Bypass

1. **By IP (`BYPASS_IPS` / Caddy `not remote_ip`)**:
   - Add your Ops static IP(s) to `BYPASS_IPS` (CSV) in `cloudflare.config.ts` and `not remote_ip 127.0.0.1 ::1 <OPS_IP>` in Caddyfile.
   - Worker checks `CF-Connecting-IP` against `config.bypassIps`.
2. **By HTTP Header (`X-Maintenance-Bypass`) — for API / `curl` smoke tests**:
   ```bash
   curl -i https://api.writebuddy.io.vn/health \
     -H "X-Maintenance-Bypass: <BYPASS_SECRET>"
   ```
3. **By Query Parameter (`?maintenance_bypass=`) — for Browser / Web**:
   - **Cloudflare Worker**: Visiting `https://writebuddy.io.vn/?maintenance_bypass=<BYPASS_SECRET>` validates the secret with constant-time comparison, derives a domain-separated SHA-256 token (`SHA-256("wb-maintenance-bypass-v1:" + secret)`), sets `Set-Cookie: wb_maintenance_bypass=<derived_sha256_token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`, and returns `302` to the clean URL without the query parameter. An invalid key returns `503`.
   - **`apps/web` build-time gate** (`resolveMaintenanceBypass` in `apps/web/src/app/maintenance-config.ts`): Visiting `?maintenance_bypass=<VITE_MAINTENANCE_BYPASS_KEY>` saves the key to `sessionStorage` (`wb_maintenance_bypass`) and strips the query parameter via `history.replaceState`. Pass `?maintenance_bypass=clear` to remove it. Note that `maintenance_bypass` is stripped/filtered from GA4 (`apps/web/index.html`) and Facebook Pixel (`apps/web/src/main.tsx`) so bypass tokens do not leak to analytics.
   - **Trust boundary warning:** `VITE_MAINTENANCE_BYPASS_KEY` is embedded in plaintext in the public frontend JS bundle. **NEVER reuse the Cloudflare Worker `BYPASS_SECRET` value** for `VITE_MAINTENANCE_BYPASS_KEY`.
