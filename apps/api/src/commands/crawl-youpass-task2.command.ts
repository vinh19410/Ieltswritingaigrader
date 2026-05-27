import { Command, CommandRunner, Option } from 'nest-commander';
import { crawlYoupassTask2 } from '../writing-question-crawler/crawl-youpass-task2';

interface CrawlOptions {
  output?: string;
}

@Command({ name: 'crawl-youpass-task2', description: 'Crawl YouPass Task 2 writing questions' })
export class CrawlYoupassTask2Command extends CommandRunner {
  async run(_passedParams: string[], options: CrawlOptions): Promise<void> {
    await crawlYoupassTask2(options.output ?? 'local-export.json');
  }

  @Option({ flags: '-o, --output <path>', description: 'Output file path' })
  parseOutput(val: string): string {
    return val;
  }
}
