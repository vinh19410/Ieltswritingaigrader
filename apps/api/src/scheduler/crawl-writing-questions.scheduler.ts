import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  ConcurrentCrawlError,
  CrawlWritingQuestionsService,
} from '../writing-question-crawler/crawl-writing-questions.service';

@Injectable()
export class CrawlWritingQuestionsScheduler {
  private readonly logger = new Logger(CrawlWritingQuestionsScheduler.name);

  constructor(private readonly crawlService: CrawlWritingQuestionsService) {}

  // 03:00 every Monday (server/container timezone — see docs/deployment-guide.md).
  // No distributed lock: the API runs single-instance on one VPS (see
  // deployment-guide.md "do not scale API replicas without a new cross-process
  // transport"), so there is no risk of two instances double-running this cron.
  // The unique `contentHash` index is still a backstop against duplicate writes.
  @Cron('0 3 * * 1')
  async weeklyCrawl(): Promise<void> {
    try {
      const summary = await this.crawlService.runCrawl({
        apply: true,
        source: 'youpass-scheduled',
      });
      this.logger.log(
        `weeklyCrawl done: inserted=${summary.inserted} updated=${summary.updated} ` +
          `orphanCandidates=${summary.orphanCandidates.length}`,
      );
    } catch (err) {
      // `ConcurrentCrawlError` means an admin-manual (or another in-process)
      // run was already in progress — the service rejected before writing
      // any `crawl_runs` record, so this is a skip, not a failure. A real
      // crawl/import failure DOES get a `failed` crawl_runs record persisted
      // by the service before it rethrows here. Either way, swallow so a bad
      // crawl never crashes the process.
      if (err instanceof ConcurrentCrawlError) {
        this.logger.warn('weeklyCrawl skipped: crawl already in progress');
      } else {
        this.logger.error('weeklyCrawl failed', (err as Error).message);
      }
    }
  }
}
