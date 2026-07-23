import { Command, CommandRunner, Option } from 'nest-commander';
import { SampleEssayFrameworkService } from '../writing-questions/sample-essay-framework.service';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';

interface PrewarmOptions {
  version?: string;
  apply?: boolean;
  activate?: boolean;
  rollback?: boolean;
}

@Command({
  name: 'prewarm-sample-essay-framework',
  description: 'Inventory, prewarm, activate, or roll back staged sample essay framework caches',
})
export class PrewarmSampleEssayFrameworkCommand extends CommandRunner {
  constructor(private readonly frameworkService: SampleEssayFrameworkService) {
    super();
  }

  async run(_passedParams: string[], options: PrewarmOptions): Promise<void> {
    if (options.rollback) {
      const activeVersion = await this.frameworkService.rollbackFramework();
      console.log(JSON.stringify({ mode: 'rollback', activeVersion }));
      return;
    }

    const version = options.version || IELTS_WRITING_FRAMEWORK_VERSION;
    const summary = await this.frameworkService.prewarmFramework(version, options.apply ?? false);
    console.log(JSON.stringify({
      mode: options.apply ? 'apply' : 'dry-run',
      version,
      ...summary,
    }));

    if (options.activate) {
      if (!options.apply) throw new Error('--activate requires --apply');
      if (summary.failed > 0) throw new Error(`Activation blocked by ${summary.failed} failed question(s)`);
      const changed = await this.frameworkService.activateFramework(version);
      console.log(JSON.stringify({ mode: 'activate', activeVersion: version, changed }));
    }
  }

  @Option({ flags: '-v, --version <version>', description: 'Framework version key (defaults to current code version)' })
  parseVersion(value: string): string {
    return value;
  }

  @Option({ flags: '-a, --apply', description: 'Generate and persist staged entries' })
  parseApply(): boolean {
    return true;
  }

  @Option({ flags: '--activate', description: 'Activate after a successful apply prewarm' })
  parseActivate(): boolean {
    return true;
  }

  @Option({ flags: '--rollback', description: 'Switch active framework back to the previous version' })
  parseRollback(): boolean {
    return true;
  }
}
