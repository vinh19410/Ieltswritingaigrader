import { expect, vi } from 'vitest';
import { cookieHeader, makeAuthHarness } from './auth-test-helpers';

// Google sign-in against the real app, with Google's token endpoint faked.

export const API = 'https://api.example.com';
export const WEB = 'https://web.example.com';
export const NONCE = 'nonce_0123456789-abcdefXYZ';
export const EMAIL = 'mai@example.com';
export const AVATAR = 'https://lh3.googleusercontent.com/a/photo';

export const harness = (overrides = {}) =>
  makeAuthHarness({
    BETTER_AUTH_URL: API,
    WEB_APP_ORIGIN: WEB,
    CORS_ORIGIN: WEB,
    GOOGLE_CLIENT_ID: 'google-client-id',
    GOOGLE_CLIENT_SECRET: 'google-client-secret',
    ...overrides,
  });
export type Harness = ReturnType<typeof harness>;

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function stubGoogle(profile: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  const idToken = [
    base64Url({ alg: 'RS256', typ: 'JWT' }),
    base64Url({
      iss: 'https://accounts.google.com',
      aud: 'google-client-id',
      sub: 'google-sub-1',
      email: EMAIL,
      email_verified: true,
      name: 'Mai Tran',
      picture: AVATAR,
      iat: now,
      exp: now + 3600,
      ...profile,
    }),
    'signature',
  ].join('.');
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith('https://oauth2.googleapis.com/token')) {
      throw new Error(`Unexpected outbound call to ${url}`);
    }
    return Response.json({
      access_token: 'google-access-token',
      id_token: idToken,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'openid email profile',
    });
  });
  vi.stubGlobal('fetch', fetchMock);
}

export async function start(h: Harness) {
  const res = await h.request(`/auth/google/start?nonce=${NONCE}`);
  expect(res.status).toBe(302);
  const google = new URL(res.headers.get('location') ?? '');
  expect(google.origin).toBe('https://accounts.google.com');
  expect(google.searchParams.get('redirect_uri')).toBe(`${API}/api/auth/callback/google`);
  return { state: google.searchParams.get('state') ?? '', cookie: cookieHeader(res.headers) };
}

export function callback(h: Harness, state: string, cookie: string) {
  return h.request(`/api/auth/callback/google?code=google-code&state=${encodeURIComponent(state)}`, {
    headers: cookie ? { cookie } : {},
  });
}

/** Runs start → Google callback and returns the callback response. */
export async function runToCallback(h: Harness) {
  const { state, cookie } = await start(h);
  return callback(h, state, cookie);
}

export async function finish(h: Harness, callbackRes: Response) {
  const location = new URL(callbackRes.headers.get('location') ?? '');
  expect(`${location.origin}${location.pathname}`).toBe(`${API}/auth/google/finish`);
  return h.request(`${location.pathname}${location.search}`, {
    headers: { cookie: cookieHeader(callbackRes.headers) },
  });
}

export const errorOf = (res: Response) => {
  const url = new URL(res.headers.get('location') ?? '');
  expect(`${url.origin}${url.pathname}`).toBe(`${WEB}/sso-callback`);
  return url.searchParams.get('error');
};
