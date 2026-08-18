import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TASK2_ESSAY_TYPES } from '@writebuddy/contracts';
import {
  selectTask2SampleTemplate,
  type Task2SampleTemplatePlan,
} from './task2-sample-template-selector';

function cohesionHas(
  plan: Task2SampleTemplatePlan,
  required: string[],
  forbidden: string[] = [],
): void {
  for (const fn of required) {
    assert.ok(plan.requiredCohesionFns.includes(fn as never), `missing cohesion ${fn}`);
  }
  for (const fn of forbidden) {
    assert.equal(plan.requiredCohesionFns.includes(fn as never), false, `unexpected cohesion ${fn}`);
  }
  assert.ok(plan.requiredCohesionFns.length >= 3);
}

describe('selectTask2SampleTemplate', () => {
  it('maps every TASK2_ESSAY_TYPES value to a stable template', () => {
    const seen = new Map<string, string>();
    for (const type of TASK2_ESSAY_TYPES) {
      const plan = selectTask2SampleTemplate(type, 'Some general essay prompt.');
      seen.set(type, plan.templateId);
      assert.ok(plan.body1Role);
      assert.ok(plan.body2Role);
      assert.ok(plan.requiredCohesionFns.includes('reference'));
      assert.ok(plan.requiredCohesionFns.includes('additive'));
    }
    assert.equal(seen.get('discussion'), 'discuss-both');
    assert.equal(seen.get('report'), 'report-generic');
    assert.equal(seen.get('problem-solution'), 'problem-solution');
    assert.equal(seen.get('two-part question'), 'two-part-generic');
    assert.equal(seen.get('advantages and disadvantages'), 'advantages-disadvantages');
    assert.equal(seen.get('advantages'), 'advantages-disadvantages');
    assert.equal(seen.get('agree or disagree'), 'agree-disagree-one-sided');
    assert.equal(seen.get('opinion'), 'agree-disagree-one-sided');
    assert.equal(seen.get('positive or negative development'), 'agree-disagree-one-sided');
    assert.equal(seen.get('causes, problems and solutions'), 'two-part-generic');
  });

  it('normalizes hyphenated Agree-or-Disagree to the opinion family', () => {
    const plan = selectTask2SampleTemplate('Agree-or-Disagree', 'Do you agree or disagree?');
    assert.equal(plan.templateId, 'agree-disagree-one-sided');
    assert.equal(plan.ideasPerBody, 1);
  });

  it('keeps enum problem-solution and two-part question off the opinion leftover', () => {
    assert.equal(
      selectTask2SampleTemplate('problem-solution', 'Write about this topic.').templateId,
      'problem-solution',
    );
    assert.equal(
      selectTask2SampleTemplate('two-part question', 'Answer both questions.').templateId,
      'two-part-generic',
    );
  });

  it('lets discuss both win an opinion mistag, not an AD or report type', () => {
    const opinion = selectTask2SampleTemplate('opinion', 'Discuss both views and give your opinion.');
    assert.equal(opinion.templateId, 'discuss-both');
    assert.equal(opinion.body1Role, 'other-view');
    assert.equal(opinion.body2Role, 'favored-view');
    assert.equal(opinion.usesCounterArgument, true);
    cohesionHas(opinion, ['reference', 'additive', 'concession', 'contrast']);

    const ad = selectTask2SampleTemplate(
      'advantages and disadvantages',
      'Discuss both views. Do the advantages outweigh the disadvantages?',
    );
    assert.equal(ad.templateId, 'advantages-disadvantages');
    assert.equal(ad.body1Role, 'lighter-side');
    assert.equal(ad.body2Role, 'heavier-side');
    assert.equal(ad.usesCounterArgument, false);

    const report = selectTask2SampleTemplate('report', 'Discuss both sides of the survey results.');
    assert.equal(report.templateId, 'report-generic');
    assert.equal(report.body1Role, 'point-1');
    assert.equal(report.body2Role, 'point-2');
  });

  it('maps to what extent on agree or disagree to balanced, not problem-solution', () => {
    const plan = selectTask2SampleTemplate(
      'agree or disagree',
      'To what extent do you agree? What problems and solutions exist?',
    );
    assert.equal(plan.templateId, 'agree-disagree-balanced');
    assert.equal(plan.usesCounterArgument, true);
    assert.equal(plan.ideasPerBody, 2);
    cohesionHas(plan, ['reference', 'additive', 'concession', 'contrast']);
  });

  it('does not treat Give reasons for your answer as CAUSE on opinion', () => {
    const plan = selectTask2SampleTemplate(
      'opinion',
      'Do you agree? Give reasons for your answer and include relevant examples.',
    );
    assert.equal(plan.templateId, 'agree-disagree-one-sided');
    assert.equal(plan.ideasPerBody, 1);
    assert.equal(plan.usesCounterArgument, false);
    cohesionHas(plan, ['reference', 'additive', 'result'], ['concession', 'contrast']);
    assert.equal(plan.body1Role, 'reason-1');
    assert.equal(plan.body2Role, 'reason-2');
  });

  it('maps outweigh on the AD family to heavier-side, not balanced', () => {
    const plan = selectTask2SampleTemplate(
      'advantages and disadvantages',
      'Do the advantages outweigh the disadvantages of remote work?',
    );
    assert.equal(plan.templateId, 'advantages-disadvantages');
    assert.equal(plan.body1Role, 'lighter-side');
    assert.equal(plan.body2Role, 'heavier-side');
    assert.notEqual(plan.templateId, 'agree-disagree-balanced');
  });

  it('maps two-part cause and effect, and verb cause next to problems as problem-solution', () => {
    const causeEffect = selectTask2SampleTemplate(
      'two-part question',
      'What are the causes of traffic? What are the effects on cities?',
    );
    assert.equal(causeEffect.templateId, 'cause-effect');
    assert.equal(causeEffect.body1Role, 'causes');
    assert.equal(causeEffect.body2Role, 'effects');

    const problemsCause = selectTask2SampleTemplate(
      'two-part question',
      'What problems does a young population cause? What solutions can governments adopt?',
    );
    assert.equal(problemsCause.templateId, 'problem-solution');
    assert.equal(problemsCause.body1Role, 'problems');
    assert.equal(problemsCause.body2Role, 'solutions');
  });

  it('maps CPS type with cause and solution to cause-solution', () => {
    const plan = selectTask2SampleTemplate(
      'causes, problems and solutions',
      'What are the causes of waste? What measures can be taken?',
    );
    assert.equal(plan.templateId, 'cause-solution');
    assert.equal(plan.body1Role, 'causes');
    assert.equal(plan.body2Role, 'solutions');
  });

  it('uses closed generic roles for two-part leftovers and report', () => {
    const two = selectTask2SampleTemplate(
      'two-part question',
      'Why has this changed? Is this a lasting trend?',
    );
    assert.equal(two.templateId, 'two-part-generic');
    assert.equal(two.body1Role, 'prompt-part-1');
    assert.equal(two.body2Role, 'prompt-part-2');
    cohesionHas(two, ['reference', 'additive', 'result'], ['concession', 'contrast']);

    const report = selectTask2SampleTemplate('report', 'Summarise the key findings.');
    assert.equal(report.templateId, 'report-generic');
    cohesionHas(report, ['reference', 'additive', 'result'], ['concession', 'contrast']);
  });

  it('restricts usesCounterArgument and ideasPerBody to the locked templates', () => {
    const one = selectTask2SampleTemplate('agree or disagree', 'Do you agree or disagree?');
    const balanced = selectTask2SampleTemplate('agree or disagree', 'To what extent do you agree?');
    const discuss = selectTask2SampleTemplate('discussion', 'Discuss both views.');
    const ad = selectTask2SampleTemplate('advantages', 'What are the advantages and disadvantages?');
    assert.equal(one.usesCounterArgument, false);
    assert.equal(one.ideasPerBody, 1);
    assert.equal(balanced.usesCounterArgument, true);
    assert.equal(balanced.ideasPerBody, 2);
    assert.equal(discuss.usesCounterArgument, true);
    assert.equal(ad.usesCounterArgument, false);
    assert.equal(ad.ideasPerBody, 2);
    assert.equal(ad.body1Role, 'advantages');
    assert.equal(ad.body2Role, 'disadvantages');
  });
});
