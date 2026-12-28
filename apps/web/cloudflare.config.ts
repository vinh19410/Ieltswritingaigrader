import { defineConfig } from 'cf/config';

export const WEB_WORKER_NAMES = {
  staging: 'writebuddy-staging',
  production: 'write-buddy',
} as const;

export function resolveWebWorkerConfig(mode: string | undefined) {
  if (mode === 'staging') {
    return {
      worker: {
        name: WEB_WORKER_NAMES.staging,
        compatibilityDate: '2026-05-05',
        assets: {
          notFoundHandling: 'single-page-application' as const,
        },
      },
    };
  }

  if (mode === 'production') {
    return {
      worker: {
        name: WEB_WORKER_NAMES.production,
        compatibilityDate: '2026-05-05',
        assets: {
          notFoundHandling: 'single-page-application' as const,
        },
        observability: {
          enabled: false,
          headSamplingRate: 1,
          logs: {
            enabled: true,
            headSamplingRate: 1,
            persist: true,
            invocationLogs: true,
          },
          traces: {
            enabled: false,
            persist: true,
            headSamplingRate: 1,
          },
        },
      },
    };
  }

  throw new Error(
    `apps/web/cloudflare.config.ts requires --mode staging or --mode production (got "${mode ?? 'unset'}").`,
  );
}

export default defineConfig(({ mode }) => resolveWebWorkerConfig(mode));
