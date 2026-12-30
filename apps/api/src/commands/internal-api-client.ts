import {
  INTERNAL_BATCH_UPSERT_MAX_ITEMS,
  type InternalBatchUpsertQuestionsResponse,
  type InternalCrawlRunCreate,
  type InternalQuestionSurfaceAction,
  type InternalUploadPresignContentType,
  type InternalUploadPresignRequest,
  type InternalWritingQuestionItem,
} from '@writebuddy/contracts';
import type { OrphanCandidate } from '../writing-question-crawler/crawl-run-summary';

const MAX_LOOKUP_CHUNK = 500;
const DEFAULT_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const ACTOR_MAX_LENGTH = 128;

export interface InternalApiClientConfig {
  baseUrl: string;
  serviceToken: string;
  actor: string;
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface InternalCrawlRunResponse {
  id: string; idempotencyKey: string; status: string; deduplicated: boolean;
}

export interface InternalUploadPresignResponse {
  uploadUrl: string; objectKey: string; expiresAt: string; publicUrl?: string;
}

export class InternalApiHttpError extends Error {
  constructor(public readonly status: number, public readonly path: string, message: string) {
    super(message);
    this.name = 'InternalApiHttpError';
  }
}

export interface InternalApiClient {
  batchUpsertWritingQuestions(items: InternalWritingQuestionItem[]): Promise<{ inserted: number; updated: number; ids: string[] }>;
  lookupExistingContentHashes(contentHashes: string[]): Promise<Set<string>>;
  findOrphanCandidates(records: Array<{ sourceUrl: string; contentHash: string }>): Promise<OrphanCandidate[]>;
  createCrawlRun(payload: InternalCrawlRunCreate, idempotencyKey: string): Promise<InternalCrawlRunResponse>;
  presignUpload(req: InternalUploadPresignRequest): Promise<InternalUploadPresignResponse>;
  uploadImageViaPresign(
    objectKey: string,
    buffer: Buffer,
    contentType?: InternalUploadPresignContentType,
    cacheControl?: string,
  ): Promise<{ objectKey: string; publicUrl?: string }>;
  mutateQuestionSurface(questionId: string, action: InternalQuestionSurfaceAction): Promise<unknown>;
}

function redactSecrets(text: string, secrets: string[]): string {
  return secrets.reduce((acc, s) => (s ? acc.split(s).join('[REDACTED]') : acc), text);
}

export function sanitizeInternalActor(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.replace(/[^A-Za-z0-9._:@/-]/g, '-').slice(0, ACTOR_MAX_LENGTH);
}

export function resolveInternalApiConfig(
  getEnv: (key: string) => string | undefined,
  defaultActor: string,
): InternalApiClientConfig | null {
  const baseUrl = getEnv('INTERNAL_API_BASE_URL')?.trim();
  const serviceToken = getEnv('INTERNAL_SERVICE_TOKEN')?.trim();
  if (!baseUrl || !serviceToken) return null;
  const actor = sanitizeInternalActor(getEnv('INTERNAL_ACTOR') ?? '') || sanitizeInternalActor(defaultActor);
  return {
    baseUrl,
    serviceToken,
    actor,
    cfAccessClientId: getEnv('CF_ACCESS_CLIENT_ID')?.trim() || undefined,
    cfAccessClientSecret: getEnv('CF_ACCESS_CLIENT_SECRET')?.trim() || undefined,
  };
}

export function createInternalApiClient(config: InternalApiClientConfig): InternalApiClient {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const serviceToken = config.serviceToken.trim();
  const actor = sanitizeInternalActor(config.actor);
  if (!baseUrl || !serviceToken || !actor) {
    throw new Error('InternalApiClient requires non-empty baseUrl, serviceToken, and actor');
  }

  const fetchFn = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const secrets = [serviceToken, config.cfAccessClientSecret?.trim() ?? ''].filter(Boolean);

  function buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${serviceToken}`,
      'x-actor': actor,
      'Content-Type': 'application/json',
      ...extra,
    };
    if (config.cfAccessClientId && config.cfAccessClientSecret) {
      headers['CF-Access-Client-Id'] = config.cfAccessClientId;
      headers['CF-Access-Client-Secret'] = config.cfAccessClientSecret;
    }
    return headers;
  }

  async function postJson<T>(path: string, body: unknown, extraHeaders?: Record<string, string>): Promise<T> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        method: 'POST',
        headers: buildHeaders(extraHeaders),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      throw new Error(`Internal API request failed for ${path}: ${redactSecrets(raw, secrets)}`);
    }

    if (!response.ok) {
      const snippet = redactSecrets((await response.text().catch(() => '')).slice(0, 300), secrets);
      const msg = `Internal API ${path} returned HTTP ${response.status}${snippet ? `: ${snippet}` : ''}`;
      throw new InternalApiHttpError(response.status, path, msg);
    }
    return (await response.json()) as T;
  }

  return {
    async batchUpsertWritingQuestions(items) {
      let inserted = 0;
      let updated = 0;
      const ids: string[] = [];
      for (let i = 0; i < items.length; i += INTERNAL_BATCH_UPSERT_MAX_ITEMS) {
        const res = await postJson<InternalBatchUpsertQuestionsResponse>('/internal/writing-questions/batch-upsert', {
          items: items.slice(i, i + INTERNAL_BATCH_UPSERT_MAX_ITEMS),
        });
        inserted += res.inserted;
        updated += res.updated;
        if (Array.isArray(res.ids)) ids.push(...res.ids);
      }
      return { inserted, updated, ids };
    },
    async lookupExistingContentHashes(contentHashes) {
      const found = new Set<string>();
      for (let i = 0; i < contentHashes.length; i += MAX_LOOKUP_CHUNK) {
        const res = await postJson<{ existingHashes: string[] }>('/internal/writing-questions/lookup-hashes', {
          contentHashes: contentHashes.slice(i, i + MAX_LOOKUP_CHUNK),
        });
        for (const hash of res.existingHashes) found.add(hash);
      }
      return found;
    },
    async findOrphanCandidates(records) {
      const orphans: OrphanCandidate[] = [];
      for (let i = 0; i < records.length; i += MAX_LOOKUP_CHUNK) {
        const res = await postJson<{ orphanCandidates: OrphanCandidate[] }>('/internal/writing-questions/orphan-candidates', {
          records: records.slice(i, i + MAX_LOOKUP_CHUNK),
        });
        orphans.push(...res.orphanCandidates);
      }
      return orphans;
    },
    createCrawlRun: (payload, idempotencyKey) =>
      postJson<InternalCrawlRunResponse>('/internal/crawl-runs', payload, { 'Idempotency-Key': idempotencyKey }),
    presignUpload: (req) => postJson<InternalUploadPresignResponse>('/internal/uploads/presign', req),
    async uploadImageViaPresign(objectKey, buffer, contentType = 'image/webp', cacheControl) {
      const presigned = await this.presignUpload({
        objectKey,
        contentType,
        sizeBytes: buffer.byteLength,
        ...(cacheControl ? { cacheControl } : {}),
      });
      let putRes: Response;
      try {
        putRes = await fetchFn(presigned.uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(buffer.byteLength),
            ...(cacheControl ? { 'Cache-Control': cacheControl } : {}),
          },
          body: new Uint8Array(buffer),
          signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
        });
      } catch (err) {
        const errName = err instanceof Error ? err.name : 'UploadError';
        throw new Error(`Presigned R2 PUT failed for ${presigned.objectKey}: ${errName}`);
      }
      if (!putRes.ok) {
        throw new InternalApiHttpError(putRes.status, presigned.objectKey, `Presigned R2 PUT failed for ${presigned.objectKey}: HTTP ${putRes.status}`);
      }
      return { objectKey: presigned.objectKey, publicUrl: presigned.publicUrl };
    },
    mutateQuestionSurface: (questionId, action) =>
      postJson(`/internal/writing-questions/${encodeURIComponent(questionId)}/surfaces`, action),
  };
}
