import { writeFileSync } from 'node:fs';
import { Command, CommandRunner, Option } from 'nest-commander';
import type { CrawlRunSummary } from '../writing-question-crawler/crawl-run-summary';
import { CrawlWritingQuestionsService } from '../writing-question-crawler/crawl-writing-questions.service';

interface CrawlWritingQuestionsOptions {
  apply?: boolean;
  source?: string;
  output?: string;
}

@Command({
  name: 'crawl-writing-questions',
  description: 'Manually run the YouPass Task 1/2 crawl-to-draft pipeline (dry-run by default)',
})
export class CrawlWritingQuestionsCommand extends CommandRunner {
  constructor(private readonly crawlService: CrawlWritingQuestionsService) {
    super();
  }

  // Any failure (guard trip, network error, DB error) propagates out of run()
  // so the process exits non-zero — the service has already recorded the
  // failed run in `crawl_runs` before rethrowing.
  async run(_passedParams: string[], options: CrawlWritingQuestionsOptions): Promise<void> {
    const summary = await this.crawlService.runCrawl({
      apply: options.apply ?? false,
      source: options.source ?? 'cli-manual',
    });

    this.printSummary(summary, options.apply ?? false);

    if (options.output) {
      writeFileSync(options.output, JSON.stringify(summary, null, 2));
      console.log(`summaryWrittenTo=${options.output}`);
    }
  }

  @Option({ flags: '-a, --apply', description: 'Apply changes (default: dry-run)' })
  parseApply(): boolean {
    return true;
  }

  @Option({ flags: '-s, --source <name>', description: 'Source name recorded on each crawled record' })
  parseSource(val: string): string {
    return val;
  }

  @Option({ flags: '-o, --output <path>', description: 'Write the run summary as JSON to this file (audit)' })
  parseOutput(val: string): string {
    return val;
  }

  private printSummary(summary: CrawlRunSummary, apply: boolean): void {
    console.log(`mode=${apply ? 'apply' : 'dry-run'}`);
    console.log(`status=${summary.status}`);
    console.log(`source=${summary.source}`);
    console.log(`read=${summary.read}`);
    console.log(`valid=${summary.valid}`);
    console.log(`invalid=${summary.invalid}`);
    console.log(`inserted=${summary.inserted}`);
    console.log(`updated=${summary.updated}`);
    console.log(`orphanCandidates=${summary.orphanCandidates.length}`);

    for (const orphan of summary.orphanCandidates) {
      console.log(`  orphan sourceUrl=${orphan.sourceUrl} publishedHash=${orphan.publishedHash} newHash=${orphan.newHash}`);
    }
  }
}
