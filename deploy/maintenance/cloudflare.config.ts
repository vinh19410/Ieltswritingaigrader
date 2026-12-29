import { bindings, defineConfig } from 'cf/config';

// Set BYPASS_SECRET securely via CLI (never commit secrets in cloudflare.config.ts):
//   cf workers secrets update BYPASS_SECRET --worker writebuddy-maintenance --type secret_text --text "<secret>"

export default defineConfig({
  worker: {
    name: 'writebuddy-maintenance',
    entrypoint: './src/worker.js',
    compatibilityDate: '2026-05-05',
    env: {
      MAINTENANCE_MODE: bindings.text('false'),
      MAINTENANCE_SCOPE: bindings.text('all'),
      ACTIVE_BACKEND: bindings.text('vps'),
      APP_NAME: bindings.text('WriteBuddy'),
      DEFAULT_LANG: bindings.text('vi'),
      MAINTENANCE_STEP: bindings.text('2'),
      ESTIMATED_END_TIME: bindings.text(''),
      MESSAGE_VI: bindings.text(''),
      MESSAGE_EN: bindings.text(''),
      SUPPORT_EMAIL: bindings.text(''),
      STATUS_URL: bindings.text(''),
      LOGIN_URL: bindings.text('/sign-in'),
      API_HOSTS: bindings.text('api.writebuddy.io.vn'),
      CORS_ALLOW_ORIGINS: bindings.text('https://writebuddy.io.vn,https://app.writebuddy.vn'),
      BYPASS_IPS: bindings.text(''),

      // Optional KV namespace for instant maintenance toggles without redeployment:
      // MAINTENANCE_KV: bindings.kv({ id: '<your-kv-namespace-id>' }),

      // Edge rate limiting bindings (exempt: /health, /version, /_maintenance/status, /payment/webhook/sepay, /clerk-webhook, /internal/*):
      API_RATE_LIMITER: bindings.rateLimit({
        namespace: '1001',
        simple: { limit: 60, period: 60 },
      }),
      AUTH_STRICT_LIMITER: bindings.rateLimit({
        namespace: '1002',
        simple: { limit: 15, period: 60 },
      }),

      // Optional Service Binding for Hono API Worker (enable prior to cutover with ACTIVE_BACKEND = "hono"):
      // HONO_API: bindings.worker({ worker: 'writebuddy-api-worker' }),
    },

    // Optional Worker routes for Cloudflare cutover (import `triggers` from 'cf/config'):
    // triggers: [
    //   triggers.fetch({ pattern: 'api.writebuddy.io.vn/*', zone: 'writebuddy.io.vn' }),
    // ],
  },
});
