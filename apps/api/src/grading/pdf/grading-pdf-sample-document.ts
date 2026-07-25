import type { PdfExportDocument } from '@writebuddy/contracts';

/** Representative document used by the local render check and the worker unit tests. */
export const sampleGradingPdfDocument: PdfExportDocument = {
  mode: 'full-test',
  brand: 'WriteBuddy',
  exportedAtIso: '2026-07-25T09:15:00.000Z',
  title: 'IELTS Full Test Study Report',
  overallBand: 6.5,
  overallNote: 'Overall uses Task 2 double-weighted average (rounded to nearest 0.5).',
  task1Band: 6,
  task2Band: 7,
  sections: [
    {
      taskKey: 'task1',
      taskLabel: 'Task 1',
      questionTitle: 'Household energy consumption',
      questionType: 'Bar chart',
      prompt: 'The chart below shows household energy consumption in four countries.',
      overallBand: 6,
      wordCount: 168,
      strengthsSummary: ['Clear overview sentence', 'Accurate data selection'],
      criteria: [
        {
          key: 'taskResponse',
          label: 'Task Response',
          band: 6,
          description: 'Covers the main trends but omits one comparison.',
          strengths: ['Overview is present and accurate'],
          weaknesses: ['Missing comparison between the two lowest countries'],
          suggestions: ['Add one sentence comparing the smallest values'],
        },
      ],
      essay: 'The bar chart illustrates household energy consumption across four countries.',
      topErrors: [
        {
          category: 'Article',
          text: 'the energy consumption increase',
          correction: 'energy consumption increased',
          explanation: 'Uncountable noun does not take a definite article here.',
        },
      ],
      improvedEssay: 'The bar chart compares household energy consumption in four countries.',
    },
    {
      taskKey: 'task2',
      taskLabel: 'Task 2',
      unavailable: true,
      unavailableReason: 'No response',
      criteria: [],
      topErrors: [],
    },
  ],
  disclaimer: 'Scores and feedback are for reference only. Official IELTS results may differ.',
};
