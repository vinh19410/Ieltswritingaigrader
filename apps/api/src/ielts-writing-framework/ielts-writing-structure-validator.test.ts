import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  countEnglishSentences,
  formatWritingStructureIssue,
  validateWritingStructure,
  type WritingParagraph,
} from './ielts-writing-structure-validator';

const task2Paragraphs: WritingParagraph[] = [
  {
    role: 'introduction',
    content: 'Many cities debate whether public transport should be free for all residents, especially as growing urban populations face congestion, pollution, and unequal access to employment. This essay argues that targeted subsidies are more sustainable than universal free travel because they balance social access with reliable long-term funding.',
  },
  {
    role: 'body1',
    content: 'Targeted support improves access for people who need it most without subsidising wealthy commuters who can comfortably pay standard fares. Low-income workers often spend a large share of their wages on daily travel after paying rent, food, utilities, and childcare costs. Reduced fares therefore let them reach jobs without sacrificing essential household spending, which supports both financial security and consistent attendance. For example, a city-funded pass can connect unemployed residents with interviews across the metropolitan area without forcing them to avoid distant opportunities. This wider access raises employment participation and reduces transport inequality over time across neighbourhoods that were previously disconnected.',
  },
  {
    role: 'body2',
    content: 'Universal free travel can place an excessive burden on public budgets that already finance hospitals, schools, housing, and emergency services. Transport networks still require trained drivers, routine maintenance, energy, station staffing, and continuous safety investment across every operating day. If fare income disappears completely, governments may delay repairs or reduce service frequency during periods of weak tax revenue. A poorly maintained network then becomes less reliable for commuters who depend on punctual services to keep jobs and appointments. Targeted discounts preserve revenue while protecting vulnerable passengers and maintaining enough funding for safe, frequent, and dependable operations.',
  },
  {
    role: 'conclusion',
    content: 'In conclusion, assistance should focus on passengers facing genuine financial barriers rather than making every journey free regardless of need. This approach improves access while keeping transport systems adequately funded, dependable, and capable of serving expanding urban communities.',
  },
];

const task1Paragraphs: WritingParagraph[] = [
  {
    role: 'introduction',
    content: 'The chart compares household spending across four selected categories in two different years, with every figure expressed as a percentage of total monthly household expenditure.',
  },
  {
    role: 'overview',
    content: 'Overall, housing remained the largest expense in both years. By contrast, spending on entertainment was consistently the smallest category.',
  },
  {
    role: 'body1',
    content: 'Housing accounted for thirty-eight percent of expenditure in the first year, before rising modestly to forty-one percent. Food represented twenty-seven percent initially and then declined to twenty-four percent. Together, these two essential categories still made up almost two thirds of household budgets. The gap between housing and food therefore became noticeably wider over the period.',
  },
  {
    role: 'body2',
    content: 'Transport rose from eighteen to twenty-one percent, making it the only other category to increase. Entertainment moved in the opposite direction, falling from seventeen to fourteen percent. Although both changes were limited to three percentage points, their rankings did not change across the two observed years. Transport remained the third-largest item, while entertainment stayed last.',
  },
];

describe('IELTS writing structural validator', () => {
  it('accepts compliant Task 2 and Task 1 paragraph structures', () => {
    assert.deepEqual(validateWritingStructure({ task: 'task2', paragraphs: task2Paragraphs }).issues, []);
    assert.deepEqual(validateWritingStructure({ task: 'task1', paragraphs: task1Paragraphs }).issues, []);
  });

  it('returns stable issue codes for role, count, and reported-word mismatches', () => {
    const result = validateWritingStructure({
      task: 'task2',
      paragraphs: task2Paragraphs.slice(0, 3),
      reportedWordCount: 999,
    });

    assert.ok(result.issues.some((issue) => issue.code === 'role_mismatch'));
    assert.ok(result.issues.some((issue) => issue.code === 'word_under_min'));
    assert.ok(result.issues.some((issue) => issue.code === 'reported_word_count_mismatch'));
  });

  it('enforces the one-sentence Task 1 introduction doctrine', () => {
    const oneSentence = validateWritingStructure({ task: 'task1', paragraphs: task1Paragraphs });
    assert.deepEqual(oneSentence.issues, []);

    const twoSentenceIntro: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'introduction'
        ? {
            ...paragraph,
            content: `${paragraph.content} The figures are percentages of monthly expenditure.`,
          }
        : paragraph,
    );
    const twoSentence = validateWritingStructure({ task: 'task1', paragraphs: twoSentenceIntro });
    const introIssue = twoSentence.issues.find((issue) => issue.code === 'introduction_sentence_count');
    assert.ok(introIssue, 'a 2-sentence Task 1 introduction must fail');
    assert.equal(introIssue?.expected, '1');
  });

  it('keeps the two-sentence Task 2 introduction requirement', () => {
    const twoSentence = validateWritingStructure({ task: 'task2', paragraphs: task2Paragraphs });
    assert.ok(!twoSentence.issues.some((issue) => issue.code === 'introduction_sentence_count'));

    const oneSentenceIntro: WritingParagraph[] = task2Paragraphs.map((paragraph) =>
      paragraph.role === 'introduction'
        ? { ...paragraph, content: 'This essay argues that targeted subsidies beat universal free travel.' }
        : paragraph,
    );
    const oneSentence = validateWritingStructure({ task: 'task2', paragraphs: oneSentenceIntro });
    const introIssue = oneSentence.issues.find((issue) => issue.code === 'introduction_sentence_count');
    assert.ok(introIssue, 'a 1-sentence Task 2 introduction must fail');
    assert.equal(introIssue?.expected, '2');
  });

  it('accepts a 3-sentence qualitative Task 1 overview and rejects 1 or 4 sentences', () => {
    const threeSentence: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? {
            ...paragraph,
            content: 'Overall, housing remained the largest expense in both years. Entertainment stayed the smallest category. The ranking of the two middle groups did not change.',
          }
        : paragraph,
    );
    assert.deepEqual(validateWritingStructure({ task: 'task1', paragraphs: threeSentence }).issues, []);

    const oneSentence: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? { ...paragraph, content: 'Overall, housing remained the largest expense in both years.' }
        : paragraph,
    );
    const oneIssue = validateWritingStructure({ task: 'task1', paragraphs: oneSentence }).issues
      .find((issue) => issue.code === 'overall_sentence_count');
    assert.ok(oneIssue);
    assert.equal(oneIssue?.expected, '2-3');

    const fourSentence: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? {
            ...paragraph,
            content: 'Housing stayed largest. Entertainment stayed smallest. Food fell. Transport rose.',
          }
        : paragraph,
    );
    assert.ok(
      validateWritingStructure({ task: 'task1', paragraphs: fourSentence }).issues
        .some((issue) => issue.code === 'overall_sentence_count'),
    );
  });

  it('flags specific figures in the overview and allows years, age bands, and word-number stages', () => {
    const withPercent: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? { ...paragraph, content: 'Overall, housing took around 54% of spending. Entertainment stayed smallest.' }
        : paragraph,
    );
    assert.ok(
      validateWritingStructure({ task: 'task1', paragraphs: withPercent }).issues
        .some((issue) => issue.code === 'overview_specific_figures'),
    );

    const withDigitStages: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? { ...paragraph, content: 'The process has 5 stages from start to finish. It is linear.' }
        : paragraph,
    );
    assert.ok(
      validateWritingStructure({ task: 'task1', paragraphs: withDigitStages }).issues
        .some((issue) => issue.code === 'overview_specific_figures'),
    );

    const allowed: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? {
            ...paragraph,
            content: 'The largest share stayed dominant from 1990 to 2010. The 15-24 group led, and the process had six stages.',
          }
        : paragraph,
    );
    assert.equal(
      validateWritingStructure({ task: 'task1', paragraphs: allowed }).issues
        .some((issue) => issue.code === 'overview_specific_figures'),
      false,
    );
  });

  it('does not embed matched figure snippets on overview issues', () => {
    const withPercent: WritingParagraph[] = task1Paragraphs.map((paragraph) =>
      paragraph.role === 'overview'
        ? { ...paragraph, content: 'Overall, housing took around 54% of spending. Entertainment stayed smallest.' }
        : paragraph,
    );
    const issue = validateWritingStructure({ task: 'task1', paragraphs: withPercent }).issues
      .find((issue) => issue.code === 'overview_specific_figures');
    assert.ok(issue);
    assert.equal(issue?.expected, undefined);
    assert.equal(issue?.actual, undefined);
  });

  it('counts abbreviations, decimals, initials, quotes, and CRLF conservatively', () => {
    assert.equal(countEnglishSentences('Dr. A. Smith reported 3.5%. E.g. costs fell. “Results improved!”\r\nThey stayed stable.'), 4);
  });

  it('gives Task 2 generation a 340-word ceiling while coaching keeps the official 300', () => {
    const filler = Array.from({ length: 35 }, (_, index) => `w${index}`).join(' ');
    const padded: WritingParagraph[] = task2Paragraphs.map((paragraph) =>
      paragraph.role === 'conclusion'
        ? { ...paragraph, content: `${paragraph.content} ${filler}` }
        : paragraph,
    );
    const wordCount = validateWritingStructure({ task: 'task2', paragraphs: padded }).wordCount;
    assert.ok(wordCount > 300 && wordCount <= 340, `fixture must land in the 301-340 band, got ${wordCount}`);

    const generation = validateWritingStructure({ task: 'task2', paragraphs: padded, generationMode: true });
    assert.ok(!generation.issues.some((issue) => issue.code === 'word_over_max'));

    const coaching = validateWritingStructure({ task: 'task2', paragraphs: padded });
    assert.ok(coaching.issues.some((issue) => issue.code === 'word_over_max'));
  });

  it('rejects Task 2 generation output beyond the 340-word repairable ceiling', () => {
    const filler = Array.from({ length: 60 }, (_, index) => `w${index}`).join(' ');
    const padded: WritingParagraph[] = task2Paragraphs.map((paragraph) =>
      paragraph.role === 'conclusion'
        ? { ...paragraph, content: `${paragraph.content} ${filler}` }
        : paragraph,
    );
    const generation = validateWritingStructure({ task: 'task2', paragraphs: padded, generationMode: true });
    const over = generation.issues.find((issue) => issue.code === 'word_over_max');
    assert.ok(over, 'output past 340 words must still fail generation');
    assert.equal(over?.expected, '<=340');
    assert.equal(over?.actual, generation.wordCount);
  });

  it('serializes issues with measured deviation for the repair loop and logs', () => {
    const formatted = formatWritingStructureIssue({ code: 'word_over_max', actual: 342, expected: '<=330' });
    assert.equal(formatted, 'word_over_max(342 vs <=330)');

    const body = formatWritingStructureIssue({ code: 'body_sentence_count', role: 'body1', actual: 2, expected: '4-7' });
    assert.equal(body, 'body_sentence_count(body1: 2 vs 4-7)');

    const bare = formatWritingStructureIssue({ code: 'role_mismatch', expected: 'introduction,body1,body2,conclusion' });
    assert.equal(bare, 'role_mismatch(introduction,body1,body2,conclusion)');
  });
});
