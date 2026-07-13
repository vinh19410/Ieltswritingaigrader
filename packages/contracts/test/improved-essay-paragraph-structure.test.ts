import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  joinImprovedEssayParagraphs,
  splitImprovedEssayParagraphs,
} from '../src/improved-essay-paragraph-structure.ts'

const paragraphs = [
  'Introduction text.',
  'Overview or first body text.',
  'Second body text.',
  'Conclusion or final body text.',
] as const

describe('improved essay paragraph structure', () => {
  it('joins exactly four non-empty paragraphs with canonical blank lines', () => {
    assert.equal(joinImprovedEssayParagraphs(paragraphs), paragraphs.join('\n\n'))
  })

  it('rejects wrong-length, empty, and nested-blank-line paragraph items', () => {
    assert.equal(joinImprovedEssayParagraphs(paragraphs.slice(0, 3)), null)
    assert.equal(joinImprovedEssayParagraphs([...paragraphs, 'Extra paragraph.']), null)
    assert.equal(joinImprovedEssayParagraphs([paragraphs[0], '   ', paragraphs[2], paragraphs[3]]), null)
    assert.equal(joinImprovedEssayParagraphs([paragraphs[0], 'Body A.\n\nBody B.', paragraphs[2], paragraphs[3]]), null)
    assert.equal(joinImprovedEssayParagraphs([paragraphs[0], 'Body A.\n\u00a0\nBody B.', paragraphs[2], paragraphs[3]]), null)
  })

  it('splits four CRLF paragraphs while preserving single newlines inside a paragraph', () => {
    const rewrite = [
      'Introduction line one.\r\nIntroduction line two.',
      paragraphs[1],
      paragraphs[2],
      paragraphs[3],
    ].join('\r\n  \r\n')

    assert.deepEqual(splitImprovedEssayParagraphs(rewrite), [
      'Introduction line one.\r\nIntroduction line two.',
      paragraphs[1],
      paragraphs[2],
      paragraphs[3],
    ])
  })

  it('rejects cached rewrites with fewer or more than four paragraphs', () => {
    assert.equal(splitImprovedEssayParagraphs(paragraphs.slice(0, 3).join('\n\n')), null)
    assert.equal(splitImprovedEssayParagraphs([...paragraphs, 'Extra paragraph.'].join('\n\n')), null)
  })
})
