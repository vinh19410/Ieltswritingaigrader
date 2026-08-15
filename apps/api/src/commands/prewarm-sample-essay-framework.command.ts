import { Command, CommandRunner, Option } from 'nest-commander';
import { SampleEssayFrameworkService } from '../writing-questions/sample-essay-framework.service';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';

interface PrewarmOptions {
  version?: string;
  apply?: boolean;
}

@Command({
  name: 'prewarm-sample-essay-framework',
  description: 'Inventory or prewarm sample essay caches for the compiled framework version (optional warm-cache tool)',
})
export class PrewarmSampleEssayFrameworkCommand extends CommandRunner {
  constructor(private readonly frameworkService: SampleEssayFrameworkService) {
    super();
  }

  async run(_passedParams: string[], options: PrewarmOptions): Promise<void> {
    const version = options.version || IELTS_WRITING_FRAMEWORK_VERSION;
    const summary = await this.frameworkService.prewarmFramework(version, options.apply ?? false);
    console.log(JSON.stringify({
      mode: options.apply ? 'apply' : 'dry-run',
      version,
      ...summary,
    }));
  }

  @Option({ flags: '-v, --version <version>', description: 'Framework version key (defaults to current code version)' })
  parseVersion(value: string): string {
    return value;
  }

  @Option({ flags: '-a, --apply', description: 'Generate and persist missing/stale entries (lazy generation also covers these on demand)' })
  parseApply(): boolean {
    return true;
  }
}
