import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseGeneratedSampleEssay } from './sample-essay-model-output';

function sectionsJson(...contents: [string, string][]): string {
  return JSON.stringify({
    sections: contents.map(([id, content]) => ({ id, content })),
  });
}

const shortIntro = 'Fast food is replacing traditional meals in many countries, and this shift harms families and societies. I completely agree that the trend is negative and deserves resistance.';

/**
 * Builds a body paragraph with `sentenceCount` sentences of roughly
 * `wordsPerSentence` words so fixtures land in exact word bands without
 * hand-counting prose.
 */
function bodyParagraph(prefix: string, sentenceCount: number, wordsPerSentence: number): string {
  return Array.from({ length: sentenceCount }, (_, index) =>
    `${prefix} number ${index} ${Array.from({ length: wordsPerSentence - 6 }, (_, w) => `w${index}-${w}`).join(' ')}`,
  ).join('. ') + '.';
}

describe('parseGeneratedSampleEssay', () => {
  it('reports the measured word overshoot in the issue string', () => {
    // Two 6-sentence bodies of ~32 words each push the essay past 340 words.
    const text = sectionsJson(
      ['introduction', shortIntro],
      ['body1', bodyParagraph('Convenience drives the shift first', 6, 28)],
      ['body2', bodyParagraph('Culture is lost in the same motion', 6, 28)],
      ['conclusion', 'In conclusion, the replacement of traditional food is a harmful trend. Families and societies should actively defend home cooking.'],
    );

    const result = parseGeneratedSampleEssay('task2', text);

    assert.ok(!result.ok);
    const over = result.issues.find((issue) => issue.startsWith('word_over_max'));
    assert.ok(over, `expected a word_over_max issue, got ${result.issues.join(',')}`);
    assert.match(over, /^word_over_max\(\d+ vs <=340\)$/u);
  });

  it('passes a structurally valid essay with no issues', () => {
    // 5 sentences x ~15 words per body keeps the fixture inside the 210-330
    // generation band without hand-counting prose.
    const text = sectionsJson(
      ['introduction', shortIntro],
      ['body1', bodyParagraph('Convenience drives the shift first', 5, 15)],
      ['body2', bodyParagraph('Culture is lost in the same motion', 5, 15)],
      ['conclusion', 'In conclusion, the replacement of traditional food is a harmful trend. Families and societies should actively defend home cooking.'],
    );

    const result = parseGeneratedSampleEssay('task2', text);

    if (!result.ok) assert.fail(`unexpected validation issues: ${result.issues.join(',')}`);
    assert.deepEqual(result.sections.map(({ id }) => id), ['introduction', 'body1', 'body2', 'conclusion']);
  });
});
