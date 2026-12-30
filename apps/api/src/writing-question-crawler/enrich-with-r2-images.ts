// Runs the YouPass watermark-removal + R2 upload pipeline (phase 1) over the
// crawled records, in place, between crawlYoupass() and the importer core.
// Only touches records whose imageUrl is actually hosted on cms.youpass.vn;
// everything else (already on R2, no image, some other host) is left alone.
//
// The pipeline factory is only invoked (constructed) when there is at least
// one YouPass image to process — this is what keeps R2 config validation
// lazy: a crawl with no images (or none from YouPass) never touches R2 env
// vars at all, and dev/CI test runs that never seed a YouPass thumbnail never
// trip the "missing R2 config" error path.
import type { ImporterRecord } from './crawl-youpass';
import type { ImageStats } from './crawl-run-summary';
import type { ImagePipeline } from './image-watermark-pipeline';

const YOUPASS_IMAGE_HOST = 'cms.youpass.vn';
const DEFAULT_CONCURRENCY = 3;

function isYoupassImageUrl(url: string | undefined): boolean {
  if (!url) return false;

  try {
    return new URL(url).hostname === YOUPASS_IMAGE_HOST;
  } catch {
    return false;
  }
}

export async function enrichWithR2Images(
  records: ImporterRecord[],
  createPipeline: () => ImagePipeline,
  concurrency = DEFAULT_CONCURRENCY,
): Promise<ImageStats> {
  const stats: ImageStats = { attempted: 0, processed: 0, failures: 0, skippedExisting: 0 };
  const targets = records.filter((rec) => rec.task === 'task1' && isYoupassImageUrl(rec.imageUrl));

  if (targets.length === 0) {
    return stats;
  }

  const pipeline = createPipeline();
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < targets.length) {
      const target = targets[nextIndex];
      nextIndex += 1;
      stats.attempted += 1;

      // `isYoupassImageUrl` above guarantees `imageUrl` is a defined string.
      const result = await pipeline.processYoupassImage(target.imageUrl as string);

      if (!result) {
        stats.failures += 1;
        continue;
      }

      if (result.cached) {
        stats.skippedExisting += 1;
      } else {
        stats.processed += 1;
      }

      target.sourceImageUrl = target.imageUrl;
      target.imageUrl = result.r2Url;
    }
  }

  const workerCount = Math.min(concurrency, targets.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return stats;
}
