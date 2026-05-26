import { Command, CommandRunner, Option } from 'nest-commander';
import { crawlYoupassTask1 } from '../writing-question-crawler/crawl-youpass-task1';

interface CrawlOptions {
  output?: string;
}

@Command({ name: 'crawl-youpass', description: 'Crawl YouPass Task 1 writing questions' })
export class CrawlYoupassTask1Command extends CommandRunner {
  async run(_passedParams: string[], options: CrawlOptions): Promise<void> {
    await crawlYoupassTask1(options.output ?? 'local-export.json');
  }

  @Option({ flags: '-o, --output <path>', description: 'Output file path' })
  parseOutput(val: string): string {
    return val;
  }
}
