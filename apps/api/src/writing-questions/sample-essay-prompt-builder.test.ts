import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CollocationGroup, GuideSection } from '@writebuddy/contracts';
import { buildSampleEssayMessages } from './sample-essay-prompt-builder';
import type { WritingQuestionSampleDoc } from './sample-essay-types';

const task2Question: WritingQuestionSampleDoc = {
  _id: {} as never,
  task: 'task2',
  type: 'discussion',
  title: 'Sports funding',
  prompt: 'Discuss both views about government sports funding.',
  status: 'published',
};

const task2Guide: GuideSection[] = [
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

const collocations: CollocationGroup[] = [
  { category: 'Chính sách', items: [{ phrase: 'allocate public funding', meaning: 'phân bổ ngân sách' }] },
  { category: 'Kết quả', items: [{ phrase: 'yield tangible benefits', meaning: 'mang lại lợi ích thực' }] },
];

describe('buildSampleEssayMessages anchoring', () => {
  it('anchors Task 2 essays on the guide skeleton and collocation vocabulary', () => {
    const messages = buildSampleEssayMessages(task2Question, undefined, [], {
      guide: { sections: task2Guide },
      collocations: { groups: collocations },
    });

    const system = String(messages[0]?.content);
    const user = JSON.stringify(messages[1]?.content);

    assert.match(system, /ANCHORING: the teacher guide .* is the source of truth/u);
    assert.match(system, /two idea clusters/u);
    assert.match(system, /ROLE:/u);
    assert.doesNotMatch(system, /Develop EXACTLY its two body ideas/u);
    assert.match(system, /at least 6 collocations/u);
    assert.match(user, /teacher-guide-data/u);
    assert.match(user, /collocation-list-data/u);
    assert.match(user, /Elite facilities drive national prestige/u);
    assert.match(user, /allocate public funding/u);
  });

  it('anchors Task 1 essays on guide hints with a smaller collocation quota', () => {
    const task1Question: WritingQuestionSampleDoc = {
      _id: {} as never,
      task: 'task1',
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      status: 'published',
    };
    const messages = buildSampleEssayMessages(
      task1Question,
      'https://cms.youpass.vn/chart.png',
      [],
      {
        guide: { sections: [{ kind: 'generic', title: 'Overview', content: 'Chọn 2 xu hướng chính' }] },
        collocations: { groups: collocations },
      },
    );

    const system = String(messages[0]?.content);
    const user = JSON.stringify(messages[1]?.content);

    assert.match(system, /ANCHORING: follow the teacher guide/u);
    assert.match(system, /generic sections/u);
    assert.match(system, /at least 4 report collocations/u);
    assert.doesNotMatch(user, /image_url/u);
    assert.match(user, /teacher-guide-data/u);
  });

  it('anchors Task 1 essays on the t1-* scaffold kinds', () => {
    const task1Question: WritingQuestionSampleDoc = {
      _id: {} as never,
      task: 'task1',
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      status: 'published',
    };
    const scaffoldGuide: GuideSection[] = [
      { kind: 't1-introduction', paraphraseHint: 'Paraphrase đề một câu.' },
      { kind: 't1-overview', visualType: 'changes-over-time', overviewHint: 'Hai xu hướng chính.' },
      { kind: 't1-body', title: 'Body 1', dataGrouping: 'Nhóm tăng.', comparisonFocus: 'So sánh mức tăng.' },
      { kind: 't1-body', title: 'Body 2', dataGrouping: 'Nhóm giảm.', comparisonFocus: 'So sánh mức giảm.' },
    ];
    const messages = buildSampleEssayMessages(task1Question, undefined, [], {
      guide: { sections: scaffoldGuide },
      collocations: { groups: collocations },
    });

    const system = String(messages[0]?.content);
    const user = JSON.stringify(messages[1]?.content);

    assert.match(system, /paraphraseHint/u);
    assert.match(system, /visualType/u);
    assert.match(system, /dataGrouping/u);
    assert.match(system, /at least 4 report collocations/u);
    assert.match(user, /paraphraseHint/u);
    assert.match(user, /teacher-guide-data/u);
  });

  it('enforces the one-sentence Task 1 introduction in hard limits', () => {
    const task1Question: WritingQuestionSampleDoc = {
      _id: {} as never,
      task: 'task1',
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      status: 'published',
    };
    const task1Messages = buildSampleEssayMessages(task1Question, undefined, [], {});
    const task1System = String(task1Messages[0]?.content);
    assert.match(task1System, /introduction exactly 1 sentence/u);
    assert.match(task1System, /overview 2-3 sentences with no specific figures/u);
    assert.doesNotMatch(task1System, /overview exactly 2 sentences/u);
    assert.match(JSON.stringify(task1Messages[1]?.content), /keep the overview qualitative/u);

    const task2Messages = buildSampleEssayMessages(task2Question, undefined, [], {});
    const task2System = String(task2Messages[0]?.content);
    assert.match(task2System, /introduction: exactly 2 sentences/u);
  });

  it('wraps guide and collocation anchor data as untrusted', () => {
    const messages = buildSampleEssayMessages(task2Question, undefined, [], {
      guide: { sections: task2Guide },
      collocations: { groups: collocations },
    });
    const user = JSON.stringify(messages[1]?.content);

    assert.match(user, /teacher-guide-data/u);
    assert.match(user, /<untrusted-teacher-guide>/u);
    assert.match(user, /collocation-list-data/u);
    assert.match(user, /<untrusted-collocation-list>/u);
  });

  it('omits anchoring rules when no cached guide or collocations exist', () => {
    const messages = buildSampleEssayMessages(task2Question, undefined, [], {});

    const system = String(messages[0]?.content);
    const user = JSON.stringify(messages[1]?.content);

    assert.doesNotMatch(system, /ANCHORING/u);
    assert.doesNotMatch(system, /VOCABULARY/u);
    assert.doesNotMatch(user, /teacher-guide-data/u);
    assert.doesNotMatch(user, /collocation-list-data/u);
  });

  it('maps collocation_usage repair issues into concrete repair instructions', () => {
    const messages = buildSampleEssayMessages(task2Question, undefined, ['collocation_usage'], {
      collocations: { groups: collocations },
    });

    assert.match(String(messages[0]?.content), /Weave in more collocation phrases verbatim/u);
  });
});
