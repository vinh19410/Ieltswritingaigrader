import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { describe, it } from 'node:test'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash'
import { normalizeWritingQuestionRecord } from './normalize-writing-question-record'

describe('createWritingQuestionContentHash', () => {
  it('is stable across whitespace-only content changes', () => {
    const first = normalizeWritingQuestionRecord(
      {
        prompt: 'The chart shows weekly library visits.',
        sampleAnswer: 'first answer',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )
    const second = normalizeWritingQuestionRecord(
      {
        prompt: ' The chart shows   weekly library visits. ',
        sampleAnswer: 'second answer',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )

    assert.equal(
      createWritingQuestionContentHash(first),
      createWritingQuestionContentHash(second),
    )
  })

  it('changes when the canonical question changes', () => {
    const first = normalizeWritingQuestionRecord(
      {
        prompt: 'The chart shows weekly library visits.',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )
    const second = normalizeWritingQuestionRecord(
      {
        prompt: 'The table shows weekly library visits.',
        task: 'Task 1',
        title: 'Library visits',
        type: 'table',
      },
      'manual-export',
    )

    assert.notEqual(
      createWritingQuestionContentHash(first),
      createWritingQuestionContentHash(second),
    )
  })

  it('hashes the same for a legacy YouPass-URL record and its R2-migrated equivalent (hash stability gate)', () => {
    const legacy = normalizeWritingQuestionRecord(
      {
        imageUrl: 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
        prompt: 'The chart shows weekly library visits.',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'youpass-weekly',
    )
    const migrated = normalizeWritingQuestionRecord(
      {
        imageUrl: 'https://cdn.example.com/writing-questions/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21.png',
        prompt: 'The chart shows weekly library visits.',
        sourceImageUrl: 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'youpass-weekly',
    )

    assert.equal(
      createWritingQuestionContentHash(legacy),
      createWritingQuestionContentHash(migrated),
    )
  })

  it('changes hash when sourceImageUrl differs, even if imageUrl (R2) is identical', () => {
    const first = normalizeWritingQuestionRecord(
      {
        imageUrl: 'https://cdn.example.com/writing-questions/same-r2-key.png',
        prompt: 'The chart shows weekly library visits.',
        sourceImageUrl: 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'youpass-weekly',
    )
    const second = normalizeWritingQuestionRecord(
      {
        imageUrl: 'https://cdn.example.com/writing-questions/same-r2-key.png',
        prompt: 'The chart shows weekly library visits.',
        sourceImageUrl: 'https://cms.youpass.vn/assets/00000000-0000-0000-0000-000000000000',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'youpass-weekly',
    )

    assert.notEqual(
      createWritingQuestionContentHash(first),
      createWritingQuestionContentHash(second),
    )
  })

  it('is unchanged for a record without sourceImageUrl (backward compat with pre-feature records)', () => {
    const record = normalizeWritingQuestionRecord(
      {
        imageUrl: 'https://example.com/some-other-host-chart.png',
        prompt: 'The chart shows weekly library visits.',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )

    // Reimplements the pre-feature algorithm (hash input keyed only off
    // `imageUrl`, no `sourceImageUrl` slot) so a future refactor cannot
    // silently change hashes for records that never had a sourceImageUrl.
    const legacyHashInput = {
      imageUrl: record.imageUrl,
      prompt: record.prompt,
      sourceUrl: record.sourceUrl ?? '',
      task: record.task,
      title: record.title,
      type: record.type,
    }
    const legacyHash = createHash('sha256')
      .update(JSON.stringify(legacyHashInput))
      .digest('hex')

    assert.equal(createWritingQuestionContentHash(record), legacyHash)
  })
})
