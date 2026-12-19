import type { SampleEssaySection } from '@writebuddy/contracts';
import {
  formatWritingStructureIssue,
  validateWritingStructure,
  type WritingParagraph,
  type WritingParagraphRole,
} from '../ielts-writing-framework/ielts-writing-structure-validator.js';
import type { IeltsWritingTask } from '../ielts-writing-framework/ielts-writing-framework.js';

export const SAMPLE_SECTION_IDS: Record<IeltsWritingTask, string[]> = {
  task1: ['introduction', 'overview', 'body1', 'body2'],
  task2: ['introduction', 'body1', 'body2', 'conclusion'],
};

export function normalizeSampleEssaySections(task: string, sections: unknown[]): SampleEssaySection[] {
  if (task !== 'task1' && task !== 'task2') throw new Error(`Unsupported writing task: ${task}`);

  const expectedIds = SAMPLE_SECTION_IDS[task];
  const expectedIdSet = new Set(expectedIds);
  const sectionMap = new Map<string, string>();
  const duplicateIds = new Set<string>();
  const extraIds = new Set<string>();

  for (const section of sections as Array<{ id?: unknown; content?: unknown }>) {
    const id = String(section.id);
    if (sectionMap.has(id)) duplicateIds.add(id);
    if (!expectedIdSet.has(id)) extraIds.add(id);
    sectionMap.set(id, String(section.content ?? '').trim());
  }

  if (sections.length !== expectedIds.length || duplicateIds.size || extraIds.size) {
    throw new Error(`Invalid AI response format: section ids must match ${expectedIds.join(', ')}`);
  }

  const missingIds = expectedIds.filter((id) => !sectionMap.get(id));
  if (missingIds.length) throw new Error(`Invalid AI response format: missing sample sections ${missingIds.join(', ')}`);

  return expectedIds.map((id) => ({ id, content: sectionMap.get(id) ?? '' }));
}

export function parseGeneratedSampleEssay(
  task: IeltsWritingTask,
  text: string,
): { ok: true; sections: SampleEssaySection[] } | { ok: false; issues: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, issues: ['invalid_json'] };
  }

  try {
    const rawSections = (parsed as { sections?: unknown }).sections;
    if (!Array.isArray(rawSections)) return { ok: false, issues: ['missing_sections'] };
    const sections = normalizeSampleEssaySections(task, rawSections);
    const paragraphs: WritingParagraph[] = sections.map(({ id, content }) => ({
      role: id as WritingParagraphRole,
      content,
    }));
    const structure = validateWritingStructure({ task, paragraphs, generationMode: true });
    if (structure.issues.length) {
      // Enriched strings keep the measured deviation (word counts, sentence
      // counts) so the repair prompt and usage logs show how far the essay
      // missed the band, not just which band it missed.
      return { ok: false, issues: structure.issues.map(formatWritingStructureIssue) };
    }
    return { ok: true, sections };
  } catch (error) {
    return { ok: false, issues: [error instanceof Error ? error.message : 'invalid_sections'] };
  }
}

/**
 * Count how many distinct suggested collocations appear in the essay text.
 * Case-insensitive with collapsed whitespace so "a sharp rise" matches "a Sharp  rise";
 * inflected variants ("rise sharply") intentionally do not match — the prompt
 * allows inflection, this is only a lenient floor for the repair loop.
 */
export function countVerbatimCollocationUsage(
  sections: SampleEssaySection[],
  phrases: string[],
): number {
  const essayText = sections
    .map(({ content }) => content.toLowerCase().replaceAll(/\s+/g, ' '))
    .join(' ');
  return phrases.filter((phrase) => {
    const needle = phrase.toLowerCase().trim().replaceAll(/\s+/g, ' ');
    return needle.length > 0 && essayText.includes(needle);
  }).length;
}
