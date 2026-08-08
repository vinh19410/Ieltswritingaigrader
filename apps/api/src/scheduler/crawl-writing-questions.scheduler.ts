import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CrawlWritingQuestionsService } from '../writing-question-crawler/crawl-writing-questions.service';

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
      // The service already persisted a `crawl_runs` failed record before
      // rethrowing — swallow here so a bad crawl never crashes the process.
      this.logger.error('weeklyCrawl failed', (err as Error).message);
    }
  }
}
