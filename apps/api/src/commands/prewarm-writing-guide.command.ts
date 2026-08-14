import { Command, CommandRunner, Option } from 'nest-commander';
import { WritingGuideService } from '../writing-questions/writing-guide.service';

interface PrewarmWritingGuideOptions {
  apply?: boolean;
  task?: 'task1' | 'task2';
}

/**
 * Inventory and prewarm the writing-guide cache for published questions.
 *
 * Dry-run (default) prints `{total, cached, wouldGenerate}` so cost can be
 * estimated before committing. `--apply` generates and persists each entry
 * whose `writingGuide.version` is missing or stale. `--task task1|task2`
 * scopes the sweep (Task 1 generic guides are cheap and rarely need
 * prewarming; Task 2 is the rich scaffold worth caching).
 *
 * No `--activate`/`--rollback` (unlike sample-essay): the guide uses a light
 * versioned cache — a version mismatch simply regenerates on the next read,
 * and the static fallback keeps the panel usable during a miss.
 *
 * Run only ONE prewarm at a time: concurrent sweeps would race on the same
 * stale questions and waste tokens (the in-flight dedupe covers concurrent
 * single-question requests, not parallel sweeps).
 */
@Command({
  name: 'prewarm-writing-guide',
  description: 'Inventory or prewarm the writing-guide cache (versioned)',
})
export class PrewarmWritingGuideCommand extends CommandRunner {
  constructor(private readonly guideService: WritingGuideService) {
    super();
  }

  async run(_passedParams: string[], options: PrewarmWritingGuideOptions): Promise<void> {
    const summary = await this.guideService.prewarmGuides(options.apply ?? false, options.task);
    console.log(
      JSON.stringify({
        mode: options.apply ? 'apply' : 'dry-run',
        ...(options.task ? { task: options.task } : {}),
        ...summary,
      }),
    );
  }

  @Option({ flags: '-a, --apply', description: 'Generate and persist stale/missing guides' })
  parseApply(): boolean {
    return true;
  }

  @Option({
    flags: '-t, --task <task>',
    description: 'Scope to one task: task1 | task2 (default: both)',
  })
  parseTask(value: string): 'task1' | 'task2' {
    if (value !== 'task1' && value !== 'task2') {
      throw new Error(`--task must be 'task1' or 'task2', got: ${value}`);
    }
    return value;
  }
}
