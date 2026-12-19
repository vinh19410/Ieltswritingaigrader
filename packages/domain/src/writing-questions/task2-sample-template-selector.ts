import { normalizeWritingQuestionType } from '../ielts-writing-framework/ielts-writing-framework.js';

export const TASK2_SAMPLE_TEMPLATE_IDS = [
  'discuss-both',
  'advantages-disadvantages',
  'problem-solution',
  'cause-solution',
  'cause-effect',
  'two-part-generic',
  'report-generic',
  'agree-disagree-one-sided',
  'agree-disagree-balanced',
] as const;

export type Task2SampleTemplateId = (typeof TASK2_SAMPLE_TEMPLATE_IDS)[number];

export const TASK2_SAMPLE_BODY_ROLES = [
  'other-view',
  'favored-view',
  'advantages',
  'disadvantages',
  'lighter-side',
  'heavier-side',
  'problems',
  'solutions',
  'causes',
  'effects',
  'prompt-part-1',
  'prompt-part-2',
  'point-1',
  'point-2',
  'reason-1',
  'reason-2',
] as const;

export type Task2SampleBodyRole = (typeof TASK2_SAMPLE_BODY_ROLES)[number];

export const TASK2_COHESION_FNS = [
  'reference',
  'additive',
  'concession',
  'contrast',
  'result',
] as const;

export type Task2CohesionFn = (typeof TASK2_COHESION_FNS)[number];

export interface Task2SampleTemplatePlan {
  templateId: Task2SampleTemplateId;
  body1Role: Task2SampleBodyRole;
  body2Role: Task2SampleBodyRole;
  usesCounterArgument: boolean;
  ideasPerBody: 1 | 2;
  requiredCohesionFns: Task2CohesionFn[];
}

const n = normalizeWritingQuestionType;
const REPORT = n('report');
const DISCUSSION = n('discussion');
const AD = new Set([n('advantages and disadvantages'), n('advantages')]);
const PS = n('problem-solution');
const CPS = n('causes, problems and solutions');
const TWO = n('two-part question');
const OPINION = new Set([
  n('agree or disagree'),
  n('opinion'),
  n('positive or negative development'),
]);

interface PromptFlags {
  both: boolean;
  extent: boolean;
  outweigh: boolean;
  outweighSentence: boolean;
  cause: boolean;
  effect: boolean;
  problem: boolean;
  solution: boolean;
}

function detectFlags(prompt: string): PromptFlags {
  const text = prompt.toLowerCase();
  const stripped = text
    .replace(/\bgive reasons(?:\s+for\s+your\s+answer)?\b/g, ' ')
    .replace(/\breasons for your answer\b/g, ' ')
    .replace(/\bproblems?\b[^.?]{0,80}\bcause\b/g, ' ')
    .replace(/\bcaused by\b/g, ' ');
  return {
    both: /\bdiscuss both\b/.test(text) || /\bboth (?:views|sides)\b/.test(text),
    extent: /\bto what extent\b/.test(text),
    outweigh: /\boutweigh\b/.test(text),
    outweighSentence: /\badvantages\b[\s\S]{0,80}\boutweigh\b[\s\S]{0,80}\bdisadvantages\b/.test(text),
    cause: /\bcauses?\b/.test(stripped) || /\breasons?\b/.test(stripped),
    effect: /\beffects?\b/.test(text) || /\bconsequences?\b/.test(text) || /\bimpacts?\b/.test(text),
    problem: /\bproblems?\b/.test(text) || /\bissues?\b/.test(text),
    solution: /\bsolutions?\b/.test(text) || /\bmeasures?\b/.test(text),
  };
}

function cohesion(counter: boolean): Task2CohesionFn[] {
  return counter
    ? ['reference', 'additive', 'concession', 'contrast']
    : ['reference', 'additive', 'result'];
}

function plan(
  templateId: Task2SampleTemplateId,
  body1Role: Task2SampleBodyRole,
  body2Role: Task2SampleBodyRole,
  extras: Partial<Pick<Task2SampleTemplatePlan, 'usesCounterArgument' | 'ideasPerBody'>> = {},
): Task2SampleTemplatePlan {
  const usesCounterArgument = extras.usesCounterArgument === true;
  return {
    templateId,
    body1Role,
    body2Role,
    usesCounterArgument,
    ideasPerBody: extras.ideasPerBody ?? 2,
    requiredCohesionFns: cohesion(usesCounterArgument),
  };
}

export function selectTask2SampleTemplate(type: string, prompt: string): Task2SampleTemplatePlan {
  const typeN = n(type);
  const flags = detectFlags(prompt);
  const inOpinionFamily = OPINION.has(typeN) || typeN === DISCUSSION;

  if (typeN === REPORT) {
    return plan('report-generic', 'point-1', 'point-2');
  }
  if (typeN === DISCUSSION || (flags.both && inOpinionFamily)) {
    return plan('discuss-both', 'other-view', 'favored-view', { usesCounterArgument: true });
  }
  if (AD.has(typeN) || (flags.outweighSentence && OPINION.has(typeN))) {
    return flags.outweigh
      ? plan('advantages-disadvantages', 'lighter-side', 'heavier-side')
      : plan('advantages-disadvantages', 'advantages', 'disadvantages');
  }
  if (typeN === PS || ((typeN === PS || typeN === CPS || typeN === TWO) && flags.problem && flags.solution && !flags.cause)) {
    return plan('problem-solution', 'problems', 'solutions');
  }
  if (typeN === CPS || typeN === TWO) {
    if (flags.cause && flags.solution) return plan('cause-solution', 'causes', 'solutions');
    if (flags.problem && flags.solution) return plan('problem-solution', 'problems', 'solutions');
    if (flags.cause && flags.effect && !flags.solution) return plan('cause-effect', 'causes', 'effects');
    return plan('two-part-generic', 'prompt-part-1', 'prompt-part-2');
  }
  if (flags.extent) {
    return plan('agree-disagree-balanced', 'other-view', 'favored-view', { usesCounterArgument: true });
  }
  return plan('agree-disagree-one-sided', 'reason-1', 'reason-2', { ideasPerBody: 1 });
}
