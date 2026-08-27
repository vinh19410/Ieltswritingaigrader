import { Command, CommandRunner, Option } from 'nest-commander';
import { WritingGuideService } from '../writing-questions/writing-guide.service';

interface PrewarmWritingGuideOptions {
  apply?: boolean;
  task?: 'task1' | 'task2';
  batchSize?: number;
  batchDelayMs?: number;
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
 * Batch processing (`--apply` only): `--batch-size N` runs up to N questions
 * concurrently per batch (via p-limit; the in-flight dedupe still coalesces
 * same-key overlap), and `--batch-delay-ms M` sleeps M ms between batches to
 * respect OpenAI rate limits. Progress prints to stderr after each batch.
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
  description: 'Inventory or prewarm the writing-guide cache (versioned, batched)',
})
export class PrewarmWritingGuideCommand extends CommandRunner {
  constructor(private readonly guideService: WritingGuideService) {
    super();
  }

  async run(_passedParams: string[], options: PrewarmWritingGuideOptions): Promise<void> {
    // Local-only tool: a mis-wired .env pointing at the production cluster
    // must not be sweepable with bulk AI writes. Same semantics as the
    // learning-content prewarm guard.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('prewarm-writing-guide is a local-only tool; refusing to run with NODE_ENV=production');
    }
    const summary = await this.guideService.prewarmGuides(options.apply ?? false, options.task, {
      batchSize: options.batchSize,
      batchDelayMs: options.batchDelayMs,
    });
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

  @Option({
    flags: '-b, --batch-size <n>',
    description: 'Concurrent questions per batch in apply mode (default: 1 = sequential)',
  })
  parseBatchSize(value: string): number {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1) {
      throw new Error(`--batch-size must be a positive integer, got: ${value}`);
    }
    return n;
  }

  @Option({
    flags: '-d, --batch-delay-ms <ms>',
    description: 'Delay between batches in apply mode, milliseconds (default: 0)',
  })
  parseBatchDelayMs(value: string): number {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`--batch-delay-ms must be a non-negative integer, got: ${value}`);
    }
    return n;
  }
}
