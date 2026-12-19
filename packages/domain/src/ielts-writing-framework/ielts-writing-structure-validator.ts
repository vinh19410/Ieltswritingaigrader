import type { IeltsWritingTask } from './ielts-writing-framework.js';
import { overviewContainsSpecificFigures } from './ielts-writing-overview-figure-lint.js';

export type WritingParagraphRole = 'introduction' | 'overview' | 'body1' | 'body2' | 'conclusion';

export interface WritingParagraph {
  role: WritingParagraphRole;
  content: string;
}

export type WritingStructureIssueCode =
  | 'role_mismatch'
  | 'empty_paragraph'
  | 'word_under_min'
  | 'word_over_max'
  | 'reported_word_count_mismatch'
  | 'introduction_sentence_count'
  | 'overall_sentence_count'
  | 'overview_specific_figures'
  | 'body_sentence_count';

export interface WritingStructureIssue {
  code: WritingStructureIssueCode;
  role?: WritingParagraphRole;
  actual?: number;
  expected?: string;
}

export interface WritingStructureValidationResult {
  wordCount: number;
  issues: WritingStructureIssue[];
}

const EXPECTED_ROLES: Record<IeltsWritingTask, WritingParagraphRole[]> = {
  task1: ['introduction', 'overview', 'body1', 'body2'],
  task2: ['introduction', 'body1', 'body2', 'conclusion'],
};

export function countWritingWords(value: string): number {
  return value.trim() ? value.trim().split(/\s+/u).length : 0;
}

export function countEnglishSentences(value: string): number {
  const protectedText = value
    .replaceAll(/\r?\n+/g, ' ')
    .replaceAll(/(\d)\.(\d)/g, '$1∯$2')
    .replaceAll(/\b(?:e\.g|i\.e|mr|mrs|ms|dr|prof|sr|jr)\./giu, (match) => match.replaceAll('.', '∯'))
    .replaceAll(/\b([A-Z])\.(?=\s+[A-Z])/g, '$1∯');

  return protectedText.match(/[.!?]+(?:["'”’\])}]+)?(?=\s|$)/gu)?.length ?? 0;
}

export function validateWritingStructure(input: {
  task: IeltsWritingTask;
  paragraphs: WritingParagraph[];
  reportedWordCount?: number;
  /**
   * Generation mode uses slightly softer word floors so mid-size models can
   * satisfy structure with one repair while still rejecting severely short output.
   * Product coaching copy continues to advertise official IELTS targets.
   */
  generationMode?: boolean;
}): WritingStructureValidationResult {
  const issues: WritingStructureIssue[] = [];
  const expectedRoles = EXPECTED_ROLES[input.task];
  const actualRoles = input.paragraphs.map(({ role }) => role);

  if (
    actualRoles.length !== expectedRoles.length
    || actualRoles.some((role, index) => role !== expectedRoles[index])
  ) {
    issues.push({ code: 'role_mismatch', expected: expectedRoles.join(',') });
  }

  for (const paragraph of input.paragraphs) {
    if (!paragraph.content.trim()) issues.push({ code: 'empty_paragraph', role: paragraph.role });
  }

  const wordCount = countWritingWords(input.paragraphs.map(({ content }) => content).join(' '));
  const minimum = input.task === 'task1'
    ? (input.generationMode ? 145 : 150)
    : (input.generationMode ? 210 : 250);
  // Mid-size generation models cannot count words precisely and routinely land
  // 330-385 on a "250-300" instruction, with one repair trimming only ~30-50
  // words; a 340 generation-mode ceiling keeps that overshoot repairable
  // instead of systematically exhausting the retry loop. Coaching surfaces
  // keep the official 300 cap.
  const maximum = input.task === 'task1' ? null : (input.generationMode ? 340 : 300);

  if (wordCount < minimum) issues.push({ code: 'word_under_min', actual: wordCount, expected: `>=${minimum}` });
  if (maximum !== null && wordCount > maximum) {
    issues.push({ code: 'word_over_max', actual: wordCount, expected: `<=${maximum}` });
  }
  if (input.reportedWordCount !== undefined && input.reportedWordCount !== wordCount) {
    issues.push({
      code: 'reported_word_count_mismatch',
      actual: input.reportedWordCount,
      expected: String(wordCount),
    });
  }

  for (const paragraph of input.paragraphs) {
    const sentenceCount = countEnglishSentences(paragraph.content);
    // A Task 1 introduction is a single-sentence paraphrase; a Task 2
    // introduction carries paraphrase + thesis across two sentences.
    if (paragraph.role === 'introduction' && sentenceCount !== (input.task === 'task1' ? 1 : 2)) {
      issues.push({
        code: 'introduction_sentence_count',
        role: paragraph.role,
        actual: sentenceCount,
        expected: input.task === 'task1' ? '1' : '2',
      });
    }
    if (paragraph.role === 'overview' && (sentenceCount < 2 || sentenceCount > 3)) {
      issues.push({ code: 'overall_sentence_count', role: paragraph.role, actual: sentenceCount, expected: '2-3' });
    }
    if (paragraph.role === 'overview' && overviewContainsSpecificFigures(paragraph.content)) {
      issues.push({ code: 'overview_specific_figures', role: paragraph.role });
    }
    // 4-7 keeps two-idea body development feasible for mid-size models while still
    // rejecting single-claim body paragraphs.
    if (input.task === 'task2' && (paragraph.role === 'body1' || paragraph.role === 'body2') && (sentenceCount < 4 || sentenceCount > 7)) {
      issues.push({ code: 'body_sentence_count', role: paragraph.role, actual: sentenceCount, expected: '4-7' });
    }
  }

  return { wordCount, issues };
}

/**
 * Serialize an issue for the generation retry loop and usage logs. Keeps the
 * measured deviation (actual/expected/role) so the repair prompt and the
 * `ai_usage_logs.error` field show how far output missed the band, not just
 * which band it missed.
 */
export function formatWritingStructureIssue(issue: WritingStructureIssue): string {
  const measurement = issue.actual !== undefined && issue.expected !== undefined
    ? `${issue.actual} vs ${issue.expected}`
    : issue.actual ?? issue.expected;
  if (issue.role !== undefined && measurement !== undefined) {
    return `${issue.code}(${issue.role}: ${measurement})`;
  }
  if (measurement !== undefined) return `${issue.code}(${measurement})`;
  return issue.code;
}
