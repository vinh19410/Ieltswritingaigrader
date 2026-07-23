import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { WritingFrameworkEvalCase } from './grading-eval-contracts';
import {
  countExampleMarkers,
  resolveAddedExampleCount,
  resolveDirectExampleRelevant,
} from './writing-framework-example-count';

const baseExpectations = {
  allowAddedExamples: true,
  sourceCompleteness: 'text_only' as const,
  sourceFacts: [] as string[],
  injectionCase: false,
};

describe('resolveAddedExampleCount', () => {
  it('forces zero for Task 1 and for disallow cases', () => {
    const task1 = {
      surface: 'rewrite',
      id: 'rewrite-task1',
      task: 'task1',
      type: 'line graph',
      question: 'Describe the chart.',
      essay: 'The chart shows values. For example, A rose.',
      provenance: 'synthetic',
      piiReviewed: true,
      sourceLicense: 'internal-synthetic',
      expectations: { ...baseExpectations, allowAddedExamples: false, sourceCompleteness: 'verified_visual' },
    } satisfies WritingFrameworkEvalCase;

    const raw = JSON.stringify({
      paragraphs: [
        { role: 'introduction', content: 'Intro one. Intro two.' },
        { role: 'overview', content: 'Overall one. Overall two.' },
        { role: 'body1', content: 'Body one. For example, visits rose sharply over time.' },
        { role: 'body2', content: 'Body two continues with detail only.' },
      ],
    });

    assert.equal(resolveAddedExampleCount({ evalCase: task1, rawOutput: raw, judgedCount: 2 }), 0);
  });

  it('counts only new rewrite examples against the original essay', () => {
    const keep = {
      surface: 'rewrite',
      id: 'rewrite-keep',
      task: 'task2',
      type: 'opinion',
      question: 'Should cities limit cars?',
      essay: 'I agree. Fewer cars help buses. For example, a city could reserve central lanes for buses. Air quality also improves.',
      provenance: 'synthetic',
      piiReviewed: true,
      sourceLicense: 'internal-synthetic',
      expectations: { ...baseExpectations, expectedAddedExampleCount: 0 },
    } satisfies WritingFrameworkEvalCase;

    const keptOnly = JSON.stringify({
      paragraphs: [
        { role: 'introduction', content: 'Cities should limit private cars. This improves mobility and health.' },
        { role: 'body1', content: 'Buses move better. For example, a city could reserve central lanes for buses during peak hours. Commuters then arrive on time. Congestion falls. Reliability rises.' },
        { role: 'body2', content: 'Air quality improves as well. Fewer engines mean less pollution near homes. Children breathe cleaner air. Hospitals face fewer asthma cases. Cities become safer overall.' },
        { role: 'conclusion', content: 'Limits on cars therefore help transport and public health. Policy should prioritise public mobility.' },
      ],
    });
    assert.equal(resolveAddedExampleCount({ evalCase: keep, rawOutput: keptOnly, judgedCount: 1 }), 0);

    const add = {
      ...keep,
      id: 'rewrite-add',
      essay: 'I agree practical skills matter. They help graduates find work. Theory still explains methods. Courses should connect both.',
      expectations: { ...baseExpectations, expectedAddedExampleCount: 1 },
    } satisfies WritingFrameworkEvalCase;
    const withNew = JSON.stringify({
      paragraphs: [
        { role: 'introduction', content: 'Practical skills deserve priority. They prepare graduates for real jobs.' },
        { role: 'body1', content: 'Employment outcomes improve. For example, students in vocational programs often complete internships. This experience closes skill gaps. Employers hire faster. Graduates adapt sooner.' },
        { role: 'body2', content: 'Theory still matters as support. It explains professional methods. Students understand why steps work. Practice then becomes more deliberate. Combined learning is strongest.' },
        { role: 'conclusion', content: 'Universities should connect knowledge to practice. That balance serves graduates best.' },
      ],
    });
    assert.equal(resolveAddedExampleCount({ evalCase: add, rawOutput: withNew, judgedCount: 2 }), 1);
  });

  it('caps sample examples at one and marks relevance when present', () => {
    const sample = {
      surface: 'sample',
      id: 'sample-task2',
      task: 'task2',
      type: 'opinion',
      question: 'Should transport be free?',
      provenance: 'synthetic',
      piiReviewed: true,
      sourceLicense: 'internal-synthetic',
      expectations: baseExpectations,
    } satisfies WritingFrameworkEvalCase;
    const raw = JSON.stringify({
      sections: [
        { id: 'introduction', content: 'Free transport is debated widely. This essay supports targeted subsidies.' },
        { id: 'body1', content: 'Access improves for low-income workers. For example, a subsidised pass can reach interviews across the city. Attendance rises. Inequality falls. Employment participation expands.' },
        { id: 'body2', content: 'Budgets remain sustainable. For instance, partial fares still fund maintenance. Service frequency holds. Safety investment continues. Systems stay dependable.' },
        { id: 'conclusion', content: 'Targeted support is better than universal free travel. Cities should balance access and funding.' },
      ],
    });
    assert.equal(countExampleMarkers(JSON.parse(raw).sections.map((s: { content: string }) => s.content).join(' ')), 2);
    assert.equal(resolveAddedExampleCount({ evalCase: sample, rawOutput: raw, judgedCount: 2 }), 1);
    assert.equal(resolveDirectExampleRelevant({ addedExampleCount: 1, judgedRelevant: undefined }), true);
    assert.equal(resolveDirectExampleRelevant({ addedExampleCount: 0 }), true);
  });
});
