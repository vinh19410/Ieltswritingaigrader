// Systemic failure guard for the YouPass image-watermark pipeline: aborts the
// crawl BEFORE the Mongo upsert when the image pipeline itself looks broken
// (e.g. Cloudflare started blocking cms.youpass.vn again, or the thumbnail
// URL shape drifted) rather than than silently upserting hundreds of drafts
// that still carry the watermarked YouPass URL.
//
// Denominator is `attempted - skippedExisting` (real download+magick+upload
// attempts only) — NOT `attempted`. Counting HEAD hits in the denominator
// would dilute the ratio at steady state (most images already on R2) to the
// point the guard never trips even when every NEW image fails.
import type { ImageStats } from './crawl-run-summary';

const FAILURE_RATE_THRESHOLD = 0.3;
const MIN_REAL_SAMPLE_SIZE = 5;

export function guardImageFailureRate(stats: ImageStats): void {
  const realAttempts = stats.attempted - stats.skippedExisting;

  if (realAttempts < MIN_REAL_SAMPLE_SIZE) {
    return;
  }

  const ratio = stats.failures / realAttempts;

  if (ratio > FAILURE_RATE_THRESHOLD) {
    throw new Error(
      `Tỷ lệ xử lý ảnh YouPass thất bại ${(ratio * 100).toFixed(1)}% ` +
        `(${stats.failures}/${realAttempts} ảnh xử lý thực sự, không tính HEAD hit) ` +
        'vượt ngưỡng 30% — huỷ crawl trước khi upsert vào MongoDB.',
    );
  }
}
