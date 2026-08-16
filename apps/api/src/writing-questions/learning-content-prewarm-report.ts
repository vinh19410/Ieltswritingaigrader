import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Learning-content surfaces the prewarm sweep covers, in dependency order. */
export type LearningContentKind = 'writing-guide' | 'collocations' | 'sample-essay';

/**
 * `success` — cache hit (`cached`) or fresh generation (`generated`).
 * `failed` — domain/validation failure (AI output rejected, missing Task 1
 *   visual, stale cache served, question not found).
 * `error` — provider/infra failure (e.g. OpenAI APIError) worth retrying later.
 */
export type LearningContentPrewarmStatus = 'success' | 'failed' | 'error';

export interface LearningContentPrewarmRecord {
  questionId: string;
  task: string;
  type: string;
  title?: string;
  content: LearningContentKind;
  status: LearningContentPrewarmStatus;
  /** `cached` | `generated` for success; the failure reason otherwise. */
  detail: string;
  durationMs?: number;
}

export interface LearningContentPrewarmTotals {
  total: number;
  cached: number;
  generated: number;
  success: number;
  failed: number;
  error: number;
  /** Dry-run only: entries missing/stale that an --apply run would generate. */
  wouldGenerate: number;
}

export interface LearningContentPrewarmSummary {
  mode: 'dry-run' | 'apply';
  task?: 'task1' | 'task2';
  essayVersion: string;
  startedAt: string;
  finishedAt: string;
  /** Set when the sweep stopped early on a sustained provider outage. */
  abortedReason?: string;
  totals: Record<LearningContentKind, LearningContentPrewarmTotals>;
  records: LearningContentPrewarmRecord[];
}

export const LEARNING_CONTENT_KINDS: readonly LearningContentKind[] = [
  'writing-guide',
  'collocations',
  'sample-essay',
];

export function emptyTotals(): LearningContentPrewarmTotals {
  return {
    total: 0,
    cached: 0,
    generated: 0,
    success: 0,
    failed: 0,
    error: 0,
    wouldGenerate: 0,
  };
}

/**
 * Resolve the default report directory by walking up from the working
 * directory to the monorepo root (first ancestor holding
 * `pnpm-workspace.yaml`) and using its `plans/reports/`. Falls back to
 * `<cwd>/plans/reports` when no workspace root is found (e.g. running the
 * compiled CLI from an unrelated directory).
 */
export function resolveDefaultReportDir(): string {
  let dir = resolve(process.cwd());
  while (true) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return join(dir, 'plans', 'reports');
    const parent = dirname(dir);
    if (parent === dir) return join(process.cwd(), 'plans', 'reports');
    dir = parent;
  }
}

function timestampForFilename(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('') + '-' + [
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
}

export function buildMarkdownReport(summary: LearningContentPrewarmSummary): string {
  const lines: string[] = [
    '# Learning-content prewarm report',
    '',
    `- Mode: **${summary.mode}**`,
    summary.task ? `- Task scope: **${summary.task}**` : '- Task scope: **task1 + task2**',
    `- Essay framework version: \`${summary.essayVersion}\``,
    `- Started: ${summary.startedAt}`,
    `- Finished: ${summary.finishedAt}`,
    ...(summary.abortedReason ? [`- **Aborted early:** ${summary.abortedReason}`] : []),
    '',
    '## Totals per content kind',
    '',
    '| Content | Total | Cached | Generated | Success | Failed | Error | Would generate (dry-run) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const kind of LEARNING_CONTENT_KINDS) {
    const t = summary.totals[kind];
    lines.push(
      `| ${kind} | ${t.total} | ${t.cached} | ${t.generated} | ${t.success} | ${t.failed} | ${t.error} | ${t.wouldGenerate} |`,
    );
  }

  const failures = summary.records.filter((r) => r.status !== 'success');
  if (failures.length > 0) {
    lines.push(
      '',
      '## Failed / errored questions',
      '',
      '| Question | Task | Type | Content | Status | Reason |',
      '| --- | --- | --- | --- | --- | --- |',
    );
    for (const record of failures) {
      // Pipes and newlines inside an AI-error snippet must not break the table.
      const reason = record.detail.replaceAll('|', '\\|').replaceAll('\n', ' ');
      lines.push(
        `| ${record.questionId} | ${record.task} | ${record.type} | ${record.content} | ${record.status} | ${reason} |`,
      );
    }
  } else if (summary.mode === 'apply') {
    lines.push('', 'No failed or errored questions.');
  }
  return lines.join('\n') + '\n';
}

export interface WrittenPrewarmReports {
  jsonPath: string;
  markdownPath: string;
}

/** Persist the run's full record set as JSON plus a human-readable summary MD. */
export async function writePrewarmReports(
  summary: LearningContentPrewarmSummary,
  reportDir: string,
): Promise<WrittenPrewarmReports> {
  await mkdir(reportDir, { recursive: true });
  const base = `prewarm-learning-content-${timestampForFilename(new Date(summary.finishedAt))}`;
  const jsonPath = join(reportDir, `${base}.json`);
  const markdownPath = join(reportDir, `${base}.md`);
  await writeFile(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  await writeFile(markdownPath, buildMarkdownReport(summary), 'utf8');
  return { jsonPath, markdownPath };
}
