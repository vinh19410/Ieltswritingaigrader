import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSampleSourceHash } from './sample-source-identity';

describe('createSampleSourceHash', () => {
  it('changes only for semantic sample inputs', () => {
    const base = createSampleSourceHash({
      task: 'task1',
      type: 'Line Graph',
      prompt: 'Compare the figures.',
      imageUrl: 'https://cdn.example.com/chart.png?version=1',
    });

    assert.equal(base, createSampleSourceHash({
      task: 'task1',
      type: ' line graph ',
      prompt: ' Compare   the figures. ',
      imageUrl: 'https://cdn.example.com/chart.png?version=1',
      title: 'Ignored title',
      sourceUrl: 'https://source.example.com/ignored',
      updatedAt: new Date(),
    }));

    assert.notEqual(base, createSampleSourceHash({
      task: 'task1',
      type: 'line graph',
      prompt: 'Compare the changed figures.',
      imageUrl: 'https://cdn.example.com/chart.png?version=1',
    }));
  });

  it('invalidates when the anchored guide or collocation cache changes', () => {
    const baseInput = {
      task: 'task2' as const,
      type: 'discussion',
      prompt: 'Discuss both views.',
      writingGuide: { sections: [{ kind: 'intro', paraphraseHint: 'a', thesisHint: 'b' }], generatedAt: new Date('2026-08-14T00:00:00Z'), version: '2' },
      collocationSuggestions: { groups: [{ category: 'Ý chính', items: [{ phrase: 'allocate funding', meaning: 'phân bổ ngân sách' }] }], generatedAt: new Date('2026-08-14T00:00:00Z') },
    };
    const base = createSampleSourceHash(baseInput);

    assert.equal(base, createSampleSourceHash(structuredClone(baseInput)));

    const regeneratedGuide = structuredClone(baseInput);
    regeneratedGuide.writingGuide.sections[0].thesisHint = 'changed';
    assert.notEqual(base, createSampleSourceHash(regeneratedGuide));

    const regeneratedCollocations = structuredClone(baseInput);
    regeneratedCollocations.collocationSuggestions.groups[0].items.push({ phrase: 'public expenditure', meaning: 'chi tiêu công' });
    assert.notEqual(base, createSampleSourceHash(regeneratedCollocations));

    const missingSurfaces = { task: baseInput.task, type: baseInput.type, prompt: baseInput.prompt };
    assert.notEqual(base, createSampleSourceHash(missingSurfaces));
  });
});
