import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseGeneratedRewriteResponse } from './grading-generated-rewrite-response'
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder'
import type { ImprovedEssayCollocation } from '@writebuddy/contracts'

const task2Paragraphs = [
  { role: 'introduction', content: 'Advertising shapes purchasing decisions when consumers pay attention to endorsements.' },
  { role: 'body1', content: 'It can build brand loyalty and improve product awareness.' },
  { role: 'body2', content: 'Emotional appeal influences buying habits and wider social trends.' },
  { role: 'conclusion', content: 'Thoughtful consumption helps people reassess consumer priorities.' },
] as const

describe('parseGeneratedRewriteResponse paragraph structure', () => {
  it('accepts Task 2 roles and joins content into the public rewrite string', () => {
    const result = parseGeneratedRewriteResponse(JSON.stringify(payload()), 'task2')

    assert.equal(result.ok, true)
    if (!result.ok) return
    assert.equal(result.data.fullEssayRewrite, task2Paragraphs.map(({ content }) => content).join('\n\n'))
    assert.equal(result.data.topicCollocations.length, 10)
  })

  it('accepts the Task 1 introduction, overview, body1, body2 sequence', () => {
    const result = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: [
        task2Paragraphs[0],
        { role: 'overview', content: task2Paragraphs[1].content },
        { role: 'body1', content: task2Paragraphs[2].content },
        { role: 'body2', content: task2Paragraphs[3].content },
      ],
    })), 'task1')

    assert.equal(result.ok, true)
  })

  it('rejects wrong role order, missing items, empty content, and visible headings', () => {
    const wrongRole = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: [task2Paragraphs[0], task2Paragraphs[2], task2Paragraphs[1], task2Paragraphs[3]],
    })), 'task2')
    const missing = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: task2Paragraphs.slice(0, 3),
    })), 'task2')
    const empty = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: [task2Paragraphs[0], { role: 'body1', content: ' ' }, task2Paragraphs[2], task2Paragraphs[3]],
    })), 'task2')
    const heading = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: [
        { role: 'introduction', content: 'Introduction: Advertising affects consumers.' },
        task2Paragraphs[1],
        task2Paragraphs[2],
        task2Paragraphs[3],
      ],
    })), 'task2')
    const dottedHeading = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: [
        { role: 'introduction', content: 'Introduction. Advertising affects consumers.' },
        task2Paragraphs[1],
        task2Paragraphs[2],
        task2Paragraphs[3],
      ],
    })), 'task2')

    assert.equal(wrongRole.ok, false)
    assert.equal(missing.ok, false)
    assert.equal(empty.ok, false)
    assert.equal(heading.ok, false)
    assert.equal(dottedHeading.ok, false)
  })

  it('rejects paragraph content containing its own blank-line separator', () => {
    const result = parseGeneratedRewriteResponse(JSON.stringify(payload({
      paragraphs: [
        task2Paragraphs[0],
        { role: 'body1', content: 'First body.\n\nHidden extra body.' },
        task2Paragraphs[2],
        task2Paragraphs[3],
      ],
    })), 'task2')

    assert.equal(result.ok, false)
  })

  it('redacts unmatched collocation phrases from validation reasons', () => {
    const missingPhrase = 'private learner phrase'
    const result = parseGeneratedRewriteResponse(JSON.stringify(payload({
      topicCollocations: [...collocations().slice(0, 9), collocation(missingPhrase)],
    })), 'task2')

    assert.equal(result.ok, false)
    if (result.ok) return
    assert.doesNotMatch(result.reason, new RegExp(missingPhrase, 'u'))
    assert.match(result.reason, /count=1/u)
  })

  it('normalizes raw generated phonetic values before returning them', () => {
    const rawCollocations = collocations().map((item) => ({ ...item, phonetic: item.phonetic.slice(1, -1) }))
    const result = parseGeneratedRewriteResponse(JSON.stringify(payload({ topicCollocations: rawCollocations })), 'task2')

    assert.equal(result.ok, true)
    if (!result.ok) return
    assert.match(result.data.topicCollocations[0]?.phonetic ?? '', /^\/.+\/$/u)
  })

  it('enforces the canonical framework only for fresh generation', () => {
    const response = JSON.stringify(payload())

    assert.equal(parseGeneratedRewriteResponse(response, 'task2').ok, true)
    const strict = parseGeneratedRewriteResponse(response, 'task2', null, { enforceFramework: true })
    assert.equal(strict.ok, false)
    if (!strict.ok) assert.match(strict.reason, /word_under_min|body_sentence_count/u)
  })
})

describe('buildFullEssayRewritePrompt paragraph output', () => {
  it('requests role/content items in Task 1 order without visible headings', () => {
    const { system, user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task1',
      type: 'line graph',
    })

    assert.match(user, /"role": "overview"/u)
    assert.match(user, /"content":/u)
    assert.doesNotMatch(user, /"fullEssayRewrite"/u)
    assert.match(system, /Do not include paragraph headings inside content/u)
  })

  it('requests the Task 2 conclusion role', () => {
    const { user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task2',
      type: 'opinion',
    })

    assert.match(user, /"role": "conclusion"/u)
    assert.doesNotMatch(user, /"role": "overview"/u)
    assert.match(user, /phonetic pronunciation/u)
    assert.match(user, /\/fəˈnet\.ɪk\//u)
    assert.doesNotMatch(user, /\bipa\b/iu)
  })
})

function payload(overrides: Record<string, unknown> = {}) {
  return {
    paragraphs: task2Paragraphs,
    topicCollocations: collocations(),
    upgradedBands: {
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 8,
      grammaticalRange: 7,
    },
    wordCount: 45,
    ...overrides,
  }
}

function collocations(): ImprovedEssayCollocation[] {
  return [
    'purchasing decisions',
    'pay attention to',
    'build brand loyalty',
    'product awareness',
    'emotional appeal',
    'buying habits',
    'social trends',
    'thoughtful consumption',
    'consumer priorities',
    'wider social trends',
  ].map(collocation)
}

function collocation(phrase: string): ImprovedEssayCollocation {
  return { phrase, phonetic: `/${phrase}/`, meaningVi: 'nghia ngan' }
}
