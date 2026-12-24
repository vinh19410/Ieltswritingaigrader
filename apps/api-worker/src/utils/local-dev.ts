import type { WorkerEnv } from '../env';
import { isReusableWritingQuestionsKey } from '../services/admin-r2-upload';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const LOCAL_DEV_FALLBACK_HMAC_KEY = 'writebuddy-local-dev-ephemeral';
const BASE64_CHUNK_BYTES = 32_766; // ~32 KB, multiple of 3 for chunked btoa
const HEX_SHA256_RE = /^[a-f0-9]{64}$/;
const textEncoder = new TextEncoder();

export interface LocalUploadSignParams {
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  expiresEpochMs: number;
}

export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.trim().toLowerCase());
}

export function isLocalDevEnabled(env: Pick<WorkerEnv, 'LOCAL_DEV_MODE'>): boolean {
  return env.LOCAL_DEV_MODE?.trim().toLowerCase() === 'true';
}

export function isLocalDevRequest(env: Pick<WorkerEnv, 'LOCAL_DEV_MODE'>, reqUrl: string): boolean {
  if (!isLocalDevEnabled(env)) return false;
  try {
    return isLoopbackHostname(new URL(reqUrl).hostname);
  } catch {
    return false;
  }
}

export function extractLocalMediaR2Key(
  imageUrl: string,
  env: Pick<WorkerEnv, 'LOCAL_DEV_MODE' | 'R2_PUBLIC_URL'>,
): string | null {
  if (!isLocalDevEnabled(env) || !imageUrl || imageUrl.includes('..') || imageUrl.includes('\\')) {
    return null;
  }
  const r2PublicRaw = env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (!r2PublicRaw) return null;

  let baseUrl: URL;
  let targetUrl: URL;
  try {
    baseUrl = new URL(r2PublicRaw);
    targetUrl = new URL(imageUrl);
  } catch {
    return null;
  }

  const okProto = (p: string) => p === 'http:' || p === 'https:';
  if (!okProto(baseUrl.protocol) || !okProto(targetUrl.protocol)) return null;
  if (!isLoopbackHostname(baseUrl.hostname) || !isLoopbackHostname(targetUrl.hostname)) return null;
  if (targetUrl.origin !== baseUrl.origin || targetUrl.search || targetUrl.hash) return null;

  const normalizedBase = `${baseUrl.origin}${baseUrl.pathname.replace(/\/+$/, '')}`;
  const normalizedTarget = targetUrl.toString();
  if (!normalizedTarget.startsWith(`${normalizedBase}/`)) return null;

  let decodedKey: string;
  try {
    decodedKey = decodeURIComponent(normalizedTarget.slice(normalizedBase.length + 1));
  } catch {
    return null;
  }

  if (decodedKey.includes('//') || decodedKey.endsWith('/')) return null;
  return isReusableWritingQuestionsKey(decodedKey) ? decodedKey : null;
}

const buildUploadPayload = (p: LocalUploadSignParams) =>
  textEncoder.encode(`${p.objectKey}\n${p.contentType}\n${p.sizeBytes}\n${p.expiresEpochMs}`);

async function importLocalUploadHmacKey(
  env: Pick<WorkerEnv, 'BETTER_AUTH_SECRET' | 'INTERNAL_SERVICE_TOKEN'>,
): Promise<CryptoKey> {
  const secret =
    env.BETTER_AUTH_SECRET?.trim() ||
    env.INTERNAL_SERVICE_TOKEN?.trim() ||
    LOCAL_DEV_FALLBACK_HMAC_KEY;
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signLocalUploadParams(
  params: LocalUploadSignParams,
  env: Pick<WorkerEnv, 'BETTER_AUTH_SECRET' | 'INTERNAL_SERVICE_TOKEN'>,
): Promise<string> {
  const key = await importLocalUploadHmacKey(env);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, buildUploadPayload(params)));
  let hex = '';
  for (let i = 0; i < bytes.byteLength; i += 1) hex += bytes[i]!.toString(16).padStart(2, '0');
  return hex;
}

export async function verifyLocalUploadParams(
  params: LocalUploadSignParams,
  signatureHex: string,
  env: Pick<WorkerEnv, 'BETTER_AUTH_SECRET' | 'INTERNAL_SERVICE_TOKEN'>,
): Promise<boolean> {
  const normalized = signatureHex.trim().toLowerCase();
  if (!HEX_SHA256_RE.test(normalized)) return false;
  const sigBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) sigBytes[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  const key = await importLocalUploadHmacKey(env);
  return crypto.subtle.verify('HMAC', key, sigBytes, buildUploadPayload(params));
}

export function encodeBytesToDataUrl(bytes: Uint8Array, contentType: string): string {
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += BASE64_CHUNK_BYTES) {
    const end = Math.min(offset + BASE64_CHUNK_BYTES, bytes.byteLength);
    let bin = '';
    for (let i = offset; i < end; i += 1) bin += String.fromCharCode(bytes[i]!);
    parts.push(btoa(bin));
  }
  return `data:${contentType};base64,${parts.join('')}`;
}

export async function readBoundedStream(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | 'too_large'> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return 'too_large';
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}
