import { randomUUID } from 'node:crypto';

export const GRADING_PDF_KEY_PREFIX = 'grading-pdfs';

/**
 * Keys must stay unguessable because the object is served from a public bucket, and they must stay
 * inside the report prefix so a bad scope id cannot write elsewhere in the bucket.
 */
const OBJECT_KEY_PATTERN = new RegExp(
  `^${GRADING_PDF_KEY_PREFIX}/[A-Za-z0-9_-]{1,64}/[A-Za-z0-9-]{8,64}\\.pdf$`,
);

export function isValidGradingPdfObjectKey(objectKey: string): boolean {
  return OBJECT_KEY_PATTERN.test(objectKey);
}

export function buildGradingPdfObjectKey(scopeId: string): string {
  const safeScopeId = scopeId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!safeScopeId) {
    throw new Error('Grading PDF scope id has no key-safe characters');
  }
  return `${GRADING_PDF_KEY_PREFIX}/${safeScopeId}/${randomUUID()}.pdf`;
}

export function buildGradingPdfPublicUrl(publicBaseUrl: string, objectKey: string): string {
  return `${publicBaseUrl.replace(/\/+$/, '')}/${objectKey}`;
}
