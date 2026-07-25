import { registerAs } from '@nestjs/config';

/**
 * The server PDF pipeline is opt-in: with no public URL configured the API reports the feature as
 * disabled and the web app keeps using its client-side renderer.
 */
export const gradingPdfConfig = registerAs('gradingPdf', () => ({
  publicUrl: process.env.GRADING_PDF_PUBLIC_URL,
  bucketName: process.env.GRADING_PDF_BUCKET_NAME,
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  retentionDays: Number(process.env.GRADING_PDF_RETENTION_DAYS ?? 90),
  renderConcurrency: Number(process.env.GRADING_PDF_RENDER_CONCURRENCY ?? 2),
  ensureWaitMs: Number(process.env.GRADING_PDF_ENSURE_WAIT_MS ?? 15000),
}));

export type GradingPdfConfig = ReturnType<typeof gradingPdfConfig>;

export const GRADING_PDF_REQUIRED_KEYS = [
  'GRADING_PDF_PUBLIC_URL',
  'GRADING_PDF_BUCKET_NAME',
  'CLOUDFLARE_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
] as const;

/**
 * Returns the keys a deployment still has to set. An empty list means the server PDF path is live;
 * a partial list is an operator mistake worth logging loudly rather than failing requests.
 */
export function missingGradingPdfConfigKeys(config: GradingPdfConfig): string[] {
  const present: Record<(typeof GRADING_PDF_REQUIRED_KEYS)[number], unknown> = {
    GRADING_PDF_PUBLIC_URL: config.publicUrl,
    GRADING_PDF_BUCKET_NAME: config.bucketName,
    CLOUDFLARE_ACCOUNT_ID: config.accountId,
    R2_ACCESS_KEY_ID: config.accessKeyId,
    R2_SECRET_ACCESS_KEY: config.secretAccessKey,
  };
  return GRADING_PDF_REQUIRED_KEYS.filter((key) => !present[key]);
}
