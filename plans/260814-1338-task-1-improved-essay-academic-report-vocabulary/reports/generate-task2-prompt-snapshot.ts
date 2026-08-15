/**
 * One-shot capture of the pre-change Task 2 rewrite prompts (system + user) for
 * every variant the Task 1 collocation-guidance change touches. The emitted JSON
 * fixture is consumed by the byte-identity gate test in
 * `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts`: after the
 * change, Task 2 prompt output must stay byte-identical to these captured
 * strings, enforced with strict equality so whitespace drift cannot slip
 * through `includes` marker assertions.
 *
 * Run BEFORE modifying `grading-rewrite-prompt-builder.ts`:
 *   cd apps/api && node --import tsx ../../plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/reports/generate-task2-prompt-snapshot.ts
 */
import { writeFileSync } from 'node:fs';
import { buildFullEssayRewritePrompt } from '../../../apps/api/src/grading/grading-rewrite-prompt-builder';
import type { EssaySubmission } from '@writebuddy/contracts';

const TASK2_ESSAY: EssaySubmission = {
  content: 'Some content about the topic under discussion.',
  question: 'Discuss both views and give your opinion.',
  task: 'task2',
  type: 'discussion',
};

const TASK1_ESSAY: EssaySubmission = {
  content: 'The chart shows data about consumption.',
  question: 'Summarise the information by selecting and reporting the main features.',
  task: 'task1',
  type: 'bar chart',
};

const variants: Record<string, () => { system: string; user: string }> = {
  base: () => buildFullEssayRewritePrompt(TASK2_ESSAY, null, {}),
  'collocation-repair': () =>
    buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
      repairIssues: [
        'Rewrite response collocations did not match improved essay: count=2, missing=[alpha collocation; beta collocation]',
      ],
    }),
  'framework-repair': () =>
    buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
      repairIssues: ['Rewrite response framework invalid: word_over_max,body_sentence_count'],
    }),
  alignment: () =>
    buildFullEssayRewritePrompt(
      TASK2_ESSAY,
      { taskResponse: 6.5, coherenceCohesion: 6.0, lexicalResource: 5.5, grammaticalRange: 6.0 },
      {
        sentenceCorrections: [
          {
            original: 'original-marker-0',
            problem: 'problem-0',
            criterion: 'grammaticalRange',
            rewrite: 'rewrite-marker-0',
          },
        ],
        logicAnalysis: [
          {
            currentLogic: 'current-logic-0',
            problem: 'problem-0',
            recommendedLogic: 'recommended-chain-0',
          },
        ],
      },
    ),
};

const snapshot: Record<string, { system: string; user: string }> = {};
for (const [name, build] of Object.entries(variants)) {
  snapshot[name] = build();
}

const fixturePath = new URL(
  '../../../apps/api/src/grading/grading-rewrite-prompt-builder.task2-prompt-snapshot.json',
  import.meta.url,
);
writeFileSync(fixturePath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
console.log(`snapshot fixture written: ${fixturePath.pathname}`);

const task1Before = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {});
const reportPath = new URL('./task1-prompt-before.txt', import.meta.url);
writeFileSync(
  reportPath,
  `=== SYSTEM ===\n${task1Before.system}\n\n=== USER ===\n${task1Before.user}\n`,
  'utf8',
);
console.log(`task 1 before-dump written: ${reportPath.pathname}`);
