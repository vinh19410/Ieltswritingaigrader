import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GuideSection } from '@writebuddy/contracts';
import { buildSampleEssayMessages } from './sample-essay-prompt-builder';
import type { WritingQuestionSampleDoc } from './sample-essay-types';

const base: WritingQuestionSampleDoc = {
  _id: {} as never,
  task: 'task2',
  type: 'discussion',
  title: 'Sports funding',
  prompt: 'Discuss both views about government sports funding.',
  status: 'published',
};

const guide: GuideSection[] = [
  { kind: 'intro', paraphraseHint: 'Giới thiệu quan điểm', thesisHint: 'Luận điểm chính' },
  {
    kind: 'body',
    title: 'Body 1',
    topicSentence: 'Elite facilities drive national prestige',
    ideas: [{ idea: 'international success', explain: 'raises profile', example: 'olympic medals', effect: 'inspires youth' }],
    collocations: [],
  },
  {
    kind: 'body',
    title: 'Body 2',
    topicSentence: 'Community facilities matter more',
    ideas: [{ idea: 'public health', explain: 'daily access', example: 'local pitches', effect: 'lower costs' }],
    collocations: [],
  },
  { kind: 'conclusion', summary: 'Tóm tắt', restate: 'Khẳng định lại' },
  { kind: 'paraphrasing', chains: [['funding rises', 'programmes expand']] },
];

describe('buildSampleEssayMessages Task 2 templates', () => {
  it('emits closed template, roles, cohesion, and forbidden stems for discussion', () => {
    const system = String(buildSampleEssayMessages(base, undefined, [], { guide: { sections: guide } })[0]?.content);
    assert.match(system, /TEMPLATE: discuss-both/u);
    assert.match(system, /BODY1: other-view/u);
    assert.match(system, /BODY2: favored-view/u);
    assert.match(system, /COHESION_REQUIRED: reference,additive,concession,contrast/u);
    assert.match(system, /FORBIDDEN stems/u);
    assert.match(system, /Firstly/u);
    assert.match(system, /Do not invent a third idea/u);
  });

  it('replaces the two-idea rubric and repair wording on one-sided Task 2', () => {
    const messages = buildSampleEssayMessages({
      ...base,
      type: 'agree or disagree',
      prompt: 'Do you agree or disagree with this statement?',
    }, undefined, ['word_over_max'], {});
    const system = String(messages[0]?.content);
    const user = JSON.stringify(messages[1]?.content);
    assert.match(system, /TEMPLATE: agree-disagree-one-sided/u);
    assert.match(system, /IDEAS_PER_BODY: 1/u);
    assert.doesNotMatch(system, /exactly 2 distinct main ideas/u);
    assert.doesNotMatch(system, /keeping two body ideas/u);
    assert.match(system, /keeping one idea per body/u);
    assert.doesNotMatch(user, /two developed body ideas/u);
    assert.match(user, /one developed idea per body/u);
    assert.doesNotMatch(system, /concession/u);
  });

  it('maps extent to balanced and AD outweigh away from balanced', () => {
    const extent = buildSampleEssayMessages({
      ...base,
      type: 'agree or disagree',
      prompt: 'To what extent do you agree or disagree?',
    }, undefined, [], {});
    assert.match(String(extent[0]?.content), /TEMPLATE: agree-disagree-balanced/u);

    const outweighSystem = String(buildSampleEssayMessages({
      ...base,
      type: 'advantages and disadvantages',
      prompt: 'Do the advantages outweigh the disadvantages of cities?',
    }, undefined, [], {})[0]?.content);
    assert.match(outweighSystem, /TEMPLATE: advantages-disadvantages/u);
    assert.match(outweighSystem, /BODY2: heavier-side/u);
    assert.doesNotMatch(outweighSystem, /TEMPLATE: agree-disagree-balanced/u);
  });

  it('maps problem-solution, cause-effect, report, and two-part leftover templates', () => {
    assert.match(String(buildSampleEssayMessages({
      ...base, type: 'problem-solution', prompt: 'Write about this topic.',
    }, undefined, [], {})[0]?.content), /TEMPLATE: problem-solution/u);
    assert.match(String(buildSampleEssayMessages({
      ...base, type: 'two-part question',
      prompt: 'What are the causes of traffic? What are the effects on cities?',
    }, undefined, [], {})[0]?.content), /TEMPLATE: cause-effect/u);
    const report = String(buildSampleEssayMessages({
      ...base, type: 'report', prompt: 'Summarise the findings.',
    }, undefined, [], {})[0]?.content);
    assert.match(report, /TEMPLATE: report-generic/u);
    assert.doesNotMatch(report, /I agree/u);
    const two = String(buildSampleEssayMessages({
      ...base, type: 'two-part question',
      prompt: 'Why has this changed? Is this a lasting trend?',
    }, undefined, [], {})[0]?.content);
    assert.match(two, /TEMPLATE: two-part-generic/u);
    assert.match(two, /BODY1: prompt-part-1/u);
  });

  it('does not add TEMPLATE or FORBIDDEN stems to Task 1 systems', () => {
    const system = String(buildSampleEssayMessages({
      _id: {} as never,
      task: 'task1',
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      status: 'published',
    }, undefined, [], {})[0]?.content);
    assert.doesNotMatch(system, /TEMPLATE:/u);
    assert.doesNotMatch(system, /FORBIDDEN stems/u);
    assert.doesNotMatch(system, /COHESION_REQUIRED/u);
  });
});
