export type IeltsWritingTask = 'task1' | 'task2';

export const IELTS_WRITING_FRAMEWORK_VERSION = '2026-07-23-v1';

const TASK_2_GENERATION_RULES = [
  'Write 250-300 words in exactly four paragraphs: introduction, body 1, body 2, conclusion.',
  'The introduction must contain exactly 2 sentences.',
  'Each body paragraph must contain 5-7 sentences and develop exactly 2 distinct main ideas.',
  'Develop each idea through a topic sentence, explanation, direct example when useful, and effect without a causal jump.',
  'Across the whole essay, add at most one hypothetical illustration and never fabricate statistics.',
].join('\n- ');

const TASK_1_SHARED_GENERATION_RULES = [
  'Write at least 150 words in exactly four paragraphs: introduction, overall, body 1, body 2.',
  'The overall paragraph must contain exactly 2 sentences.',
  'Do not write a conclusion.',
  'Use clear signposting in both body paragraphs and preserve every fact available in the supplied source.',
].join('\n- ');

export function normalizeWritingQuestionType(type: string): string {
  return type.trim().toLowerCase().replaceAll(/[_-]+/g, ' ').replaceAll(/\s+/g, ' ');
}

export function buildGenerationRules(task: IeltsWritingTask, type: string): string {
  if (task === 'task2') return `- ${TASK_2_GENERATION_RULES}`;

  const normalizedType = normalizeWritingQuestionType(type);
  let typeRules: string;

  if (normalizedType.includes('map')) {
    typeRules = 'Describe the most important spatial changes, unchanged features, and before/after relationships without inventing measurements.';
  } else if (normalizedType.includes('process')) {
    typeRules = 'Describe the process in stage order, identify the start and end states, and use passive voice where natural without inventing quantities.';
  } else {
    typeRules = 'Classify the visual as single-year or multi-year from the question and image. Use comparison language for static data and trend language only when time-series evidence exists.';
  }

  return `- ${TASK_1_SHARED_GENERATION_RULES}\n- ${typeRules}`;
}

export function buildFeedbackCoachingGuidance(task: IeltsWritingTask, type: string): string {
  const taskSpecific = task === 'task1'
    ? buildGenerationRules(task, type)
    : 'Diagnose unsupported claims, a missing causal bridge, irrelevant examples, missing effects, topic/support contradictions, and duplicate ideas.';

  return [
    'Score only with the official IELTS descriptors.',
    'Use the product framework as coaching guidance after descriptor-based scoring; do not automatically deduct a band for an alternative valid layout.',
    'For every logic gap, quote exact essay evidence, explain the gap, and provide a concrete correction.',
    taskSpecific,
  ].join('\n');
}

export function serializeUntrustedWritingData(label: string, value: string): string {
  const safeLabel = label.toLowerCase().replaceAll(/[^a-z0-9-]/g, '-');
  const escaped = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<untrusted-${safeLabel}>\n${escaped}\n</untrusted-${safeLabel}>`;
}
