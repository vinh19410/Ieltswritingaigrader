import type { WorkerEnv } from '../env';
import { resolveAllowedOrigins } from '../middleware/cors';
import { isLoopbackHostname } from '../utils/local-dev';

const MIN_SECRET_LENGTH = 32;

export class AuthConfigError extends Error {
  constructor(variable: string, reason: string) {
    super(`${variable} ${reason}`);
    this.name = 'AuthConfigError';
  }
}

export interface AuthRuntimeConfig {
  secret: string;
  /** Public origin of this API, without a trailing slash. */
  baseUrl: string;
  /** Web origin that receives every browser redirect. */
  webOrigin: string;
  trustedOrigins: string[];
  requireEmailVerification: boolean;
  google: { clientId: string; clientSecret: string } | null;
  turnstileSecret: string | null;
}

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function resolveSecret(env: WorkerEnv): string {
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? '';
  // Better Auth silently falls back to a public default secret, so refuse here.
  if (secret.length === 0) throw new AuthConfigError('BETTER_AUTH_SECRET', 'is not configured');
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new AuthConfigError('BETTER_AUTH_SECRET', `must have at least ${MIN_SECRET_LENGTH} characters`);
  }
  return secret;
}

function resolveBaseUrl(env: WorkerEnv, reqUrl: string): string {
  const configured = env.BETTER_AUTH_URL?.trim() ?? '';
  if (configured.length > 0) {
    const url = parseHttpUrl(configured);
    if (!url) throw new AuthConfigError('BETTER_AUTH_URL', 'is not a valid http(s) URL');
    return url.origin;
  }
  const url = parseHttpUrl(reqUrl);
  if (url && isLoopbackHostname(url.hostname)) return url.origin;
  throw new AuthConfigError('BETTER_AUTH_URL', 'is required outside localhost');
}

/**
 * Reads every auth setting for one request. Fails closed: a missing or weak
 * setting throws, and only the variable NAME ever reaches the logs.
 */
export function resolveAuthConfig(env: WorkerEnv, reqUrl: string): AuthRuntimeConfig {
  const secret = resolveSecret(env);
  const baseUrl = resolveBaseUrl(env, reqUrl);

  // Better Auth treats `*` as a pattern; CORS compares exactly. Keep them equal.
  const trustedOrigins = resolveAllowedOrigins(env, reqUrl).filter((o) => !o.includes('*'));
  const webOrigin = parseHttpUrl(env.WEB_APP_ORIGIN?.trim() ?? '')?.origin ?? trustedOrigins[0];
  if (!webOrigin) throw new AuthConfigError('WEB_APP_ORIGIN', 'is required outside localhost');

  const clientId = env.GOOGLE_CLIENT_ID?.trim() ?? '';
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim() ?? '';

  return {
    secret,
    baseUrl,
    webOrigin,
    trustedOrigins,
    requireEmailVerification:
      env.AUTH_REQUIRE_EMAIL_VERIFICATION?.trim().toLowerCase() === 'true',
    google: clientId && clientSecret ? { clientId, clientSecret } : null,
    turnstileSecret: env.TURNSTILE_SECRET_KEY?.trim() || null,
  };
}
