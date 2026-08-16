import { Command, CommandRunner, Option } from 'nest-commander';
import { LearningContentPrewarmService } from '../writing-questions/learning-content-prewarm.service';
import {
  resolveDefaultReportDir,
  writePrewarmReports,
} from '../writing-questions/learning-content-prewarm-report';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';

interface PrewarmLearningContentOptions {
  apply?: boolean;
  task?: 'task1' | 'task2';
  essayVersion?: string;
  batchSize?: number;
  batchDelayMs?: number;
  limit?: number;
  reportDir?: string;
}

/**
 * Local-only sweep that prewarms the full learning-content surface for
 * published questions — writing guide → collocations → sample essay — and
 * writes a per-question tracking report (success [cached|generated] /
 * failed / error with reasons) to `<repo>/plans/reports/`.
 *
 * LOCAL ONLY: the command refuses to run with NODE_ENV=production; point
 * `apps/api/.env` at the dev database (never the prod cluster) before
 * running. Dry-run (default) inventories what --apply would generate.
 *
 * Run only ONE prewarm at a time (this or the single-kind commands):
 * concurrent sweeps race on the same stale questions and waste tokens.
 */
@Command({
  name: 'prewarm-learning-content',
  description: 'Local-only prewarm of guide + collocations + sample essays with per-question tracking report',
})
export class PrewarmLearningContentCommand extends CommandRunner {
  constructor(private readonly prewarmService: LearningContentPrewarmService) {
    super();
  }

  async run(passedParams: string[], options: PrewarmLearningContentOptions): Promise<void> {
    // Newer pnpm forwards a `--` separator to the script, and commander then
    // treats everything after it as positional text — flags silently stop
    // being flags and the sweep would quietly dry-run. Refuse loudly instead.
    if (passedParams.length > 0) {
      throw new Error(
        `Unexpected positional argument(s): ${passedParams.join(' ')}. ` +
          'A `--` separator before the flags makes the CLI ignore them. ' +
          'Attach flags directly, e.g.: pnpm --filter @writebuddy/api prewarm:learning-content --apply',
      );
    }
    const summary = await this.prewarmService.prewarmAll({
      apply: options.apply,
      task: options.task,
      essayVersion: options.essayVersion,
      batchSize: options.batchSize,
      batchDelayMs: options.batchDelayMs,
      limit: options.limit,
    });

    // Print the summary before attempting the report write: a full sweep can
    // spend hours of AI calls, and the totals must reach the user even when
    // the report directory is unwritable (records then survive only here).
    console.log(
      JSON.stringify({
        mode: summary.mode,
        ...(summary.task ? { task: summary.task } : {}),
        essayVersion: summary.essayVersion,
        ...(summary.abortedReason ? { aborted: summary.abortedReason } : {}),
        totals: summary.totals,
      }),
    );

    if (summary.mode === 'apply') {
      let reports: Awaited<ReturnType<typeof writePrewarmReports>> | undefined;
      try {
        reports = await writePrewarmReports(summary, options.reportDir ?? resolveDefaultReportDir());
      } catch (error) {
        console.error('Failed to write prewarm reports:', error);
      }
      if (reports) {
        console.log(
          JSON.stringify({ reportJson: reports.jsonPath, reportMarkdown: reports.markdownPath }),
        );
      }

      const broken = Object.values(summary.totals).reduce(
        (sum, totals) => sum + totals.failed + totals.error,
        0,
      );
      if (broken > 0 || !reports) process.exitCode = 1;
    }
  }

  @Option({ flags: '-a, --apply', description: 'Generate and persist missing/stale caches (dry-run is the default)' })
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
    flags: '-e, --essay-version <version>',
    description: `Sample-essay framework version key (defaults to current code version ${IELTS_WRITING_FRAMEWORK_VERSION})`,
  })
  parseEssayVersion(value: string): string {
    return value;
  }

  @Option({
    flags: '-b, --batch-size <n>',
    description: 'Concurrent questions per batch per content kind in apply mode (default: 1 = sequential)',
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

  @Option({
    flags: '-l, --limit <n>',
    description: 'Process only the first N published questions (smoke runs against real env)',
  })
  parseLimit(value: string): number {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1) {
      throw new Error(`--limit must be a positive integer, got: ${value}`);
    }
    return n;
  }

  @Option({
    flags: '-r, --report-dir <dir>',
    description: 'Directory for the tracking report files (default: <repo>/plans/reports)',
  })
  parseReportDir(value: string): string {
    return value;
  }
}
