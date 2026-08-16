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

  it('tags each rejection with a stable, non-prose failure code', () => {
    const empty = parseGeneratedRewriteResponse('   ', 'task2')
    const invalidJson = parseGeneratedRewriteResponse('not json', 'task2')
    const collocationMismatch = parseGeneratedRewriteResponse(JSON.stringify(payload({
      topicCollocations: [...collocations().slice(0, 9), collocation('private learner phrase')],
    })), 'task2')

    assert.equal(empty.ok, false)
    if (!empty.ok) assert.equal(empty.code, 'empty_response')
    assert.equal(invalidJson.ok, false)
    if (!invalidJson.ok) assert.equal(invalidJson.code, 'invalid_json')
    assert.equal(collocationMismatch.ok, false)
    if (!collocationMismatch.ok) assert.equal(collocationMismatch.code, 'collocation_mismatch')
  })

  it('tags framework-invalid rejections with the framework_structure code', () => {
    const response = JSON.stringify(payload())
    const strict = parseGeneratedRewriteResponse(response, 'task2', null, { enforceFramework: true })

    assert.equal(strict.ok, false)
    if (!strict.ok) assert.equal(strict.code, 'framework_structure')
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

  it('rejects framework rewrites that only partially match collocations', () => {
    // Five phrases appear in the essay; five invented ones do not — still reject.
    const partialPhrases = [
      'public transport',
      'targeted subsidies',
      'low-income workers',
      'daily travel',
      'city-funded pass',
      'invented collocation one',
      'invented collocation two',
      'invented collocation three',
      'invented collocation four',
      'invented collocation five',
    ]
    const paragraphs = [
      {
        role: 'introduction',
        content: 'Many cities debate whether public transport should be free for all residents, especially as growing urban populations face congestion, pollution, and unequal access to employment. This essay argues that targeted subsidies are more sustainable than universal free travel because they balance social access with reliable long-term funding.',
      },
      {
        role: 'body1',
        content: 'Targeted support improves access for people who need it most without subsidising wealthy commuters who can comfortably pay standard fares. Low-income workers often spend a large share of their wages on daily travel after paying rent, food, utilities, and childcare costs. Reduced fares therefore let them reach jobs without sacrificing essential household spending, which supports both financial security and consistent attendance. For example, a city-funded pass can connect unemployed residents with interviews across the metropolitan area without forcing them to avoid distant opportunities. This wider access raises employment participation and reduces transport inequality over time across neighbourhoods that were previously disconnected.',
      },
      {
        role: 'body2',
        content: 'Universal free travel can place an excessive burden on public budgets that already finance hospitals, schools, housing, and emergency services. Transport networks still require trained drivers, routine maintenance, energy, station staffing, and continuous safety investment across every operating day. If fare income disappears completely, governments may delay repairs or reduce service frequency during periods of weak tax revenue. A poorly maintained network then becomes less reliable for commuters who depend on punctual services to keep jobs and appointments. Targeted discounts preserve revenue while protecting vulnerable passengers and maintaining enough funding for safe, frequent, and dependable operations.',
      },
      {
        role: 'conclusion',
        content: 'In conclusion, assistance should focus on passengers facing genuine financial barriers rather than making every journey free regardless of need. This approach improves access while keeping transport systems adequately funded, dependable, and capable of serving expanding urban communities.',
      },
    ]
    const result = parseGeneratedRewriteResponse(JSON.stringify({
      paragraphs,
      topicCollocations: partialPhrases.map((phrase) => ({
        phrase,
        phonetic: `/${phrase}/`,
        meaningVi: 'nghia',
      })),
      upgradedBands: {
        taskResponse: 7,
        coherenceCohesion: 7,
        lexicalResource: 7,
        grammaticalRange: 7,
      },
      wordCount: 280,
    }), 'task2', null, { enforceFramework: true })

    assert.equal(result.ok, false)
    if (result.ok) return
    assert.match(result.reason, /collocations did not match/u)
    assert.match(result.reason, /count=5/u)
  })

  it('rejects English respelling phonetic values on the generation path with a schema_invalid code', () => {
    const respelledCollocations = [
      ...collocations().slice(0, 9),
      { ...collocations()[9], phonetic: '/WAH-ching/' },
    ]
    const result = parseGeneratedRewriteResponse(JSON.stringify(payload({ topicCollocations: respelledCollocations })), 'task2')

    assert.equal(result.ok, false)
    if (result.ok) return
    assert.equal(result.code, 'schema_invalid')
    assert.match(result.reason, /phonetic/iu)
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

  it('auto-corrects misreported wordCount when framework prose is otherwise valid', () => {
    // Reuse the validated Task 2 fixture paragraphs from the structure suite shape.
    const paragraphs = [
      {
        role: 'introduction',
        content: 'Many cities debate whether public transport should be free for all residents, especially as growing urban populations face congestion, pollution, and unequal access to employment. This essay argues that targeted subsidies are more sustainable than universal free travel because they balance social access with reliable long-term funding.',
      },
      {
        role: 'body1',
        content: 'Targeted support improves access for people who need it most without subsidising wealthy commuters who can comfortably pay standard fares. Low-income workers often spend a large share of their wages on daily travel after paying rent, food, utilities, and childcare costs. Reduced fares therefore let them reach jobs without sacrificing essential household spending, which supports both financial security and consistent attendance. For example, a city-funded pass can connect unemployed residents with interviews across the metropolitan area without forcing them to avoid distant opportunities. This wider access raises employment participation and reduces transport inequality over time across neighbourhoods that were previously disconnected.',
      },
      {
        role: 'body2',
        content: 'Universal free travel can place an excessive burden on public budgets that already finance hospitals, schools, housing, and emergency services. Transport networks still require trained drivers, routine maintenance, energy, station staffing, and continuous safety investment across every operating day. If fare income disappears completely, governments may delay repairs or reduce service frequency during periods of weak tax revenue. A poorly maintained network then becomes less reliable for commuters who depend on punctual services to keep jobs and appointments. Targeted discounts preserve revenue while protecting vulnerable passengers and maintaining enough funding for safe, frequent, and dependable operations.',
      },
      {
        role: 'conclusion',
        content: 'In conclusion, assistance should focus on passengers facing genuine financial barriers rather than making every journey free regardless of need. This approach improves access while keeping transport systems adequately funded, dependable, and capable of serving expanding urban communities.',
      },
    ]
    const collocationPhrases = [
      'public transport',
      'targeted subsidies',
      'low-income workers',
      'daily travel',
      'city-funded pass',
      'employment participation',
      'public budgets',
      'service frequency',
      'vulnerable passengers',
      'urban communities',
    ]
    const result = parseGeneratedRewriteResponse(JSON.stringify({
      paragraphs,
      topicCollocations: collocationPhrases.map((phrase) => ({
        phrase,
        phonetic: `/${phrase}/`,
        meaningVi: 'nghia',
      })),
      upgradedBands: {
        taskResponse: 7,
        coherenceCohesion: 7,
        lexicalResource: 7,
        grammaticalRange: 7,
      },
      wordCount: 9999,
    }), 'task2', null, { enforceFramework: true })

    assert.equal(result.ok, true, result.ok ? '' : result.reason)
    if (!result.ok) return
    assert.notEqual(result.data.wordCount, 9999)
    assert.ok(result.data.wordCount >= 250)
  })

  it('flags a Task 1 overview that still names specific figures under enforceFramework', () => {
    const paragraphs = [
      {
        role: 'introduction',
        content: 'The chart compares household spending across four selected categories in two different years, with every figure expressed as a percentage of total monthly household expenditure.',
      },
      {
        role: 'overview',
        content: 'Overall, housing took around 54% of spending in both years. Entertainment stayed the smallest category.',
      },
      {
        role: 'body1',
        content: 'Housing accounted for thirty-eight percent of expenditure in the first year, before rising modestly to forty-one percent. Food represented twenty-seven percent initially and then declined to twenty-four percent. Together, these two essential categories still made up almost two thirds of household budgets. The gap between housing and food therefore became noticeably wider over the period.',
      },
      {
        role: 'body2',
        content: 'Transport rose from eighteen to twenty-one percent, making it the only other category to increase. Entertainment moved in the opposite direction, falling from seventeen to fourteen percent. Although both changes were limited to three percentage points, their rankings did not change across the two observed years. Transport remained the third-largest item, while entertainment stayed last.',
      },
    ]
    const phrases = [
      'household spending',
      'monthly household',
      'essential categories',
      'household budgets',
      'noticeably wider',
      'only other category',
      'opposite direction',
      'percentage points',
      'third-largest item',
      'entertainment stayed last',
    ]
    const result = parseGeneratedRewriteResponse(JSON.stringify({
      paragraphs,
      topicCollocations: phrases.map((phrase) => ({
        phrase,
        phonetic: `/${phrase}/`,
        meaningVi: 'nghia',
      })),
      upgradedBands: {
        taskResponse: 7,
        coherenceCohesion: 7,
        lexicalResource: 7,
        grammaticalRange: 7,
      },
      wordCount: 180,
    }), 'task1', null, { enforceFramework: true })

    assert.equal(result.ok, false)
    if (result.ok) return
    assert.equal(result.code, 'framework_structure')
    assert.match(result.reason, /overview_specific_figures/u)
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

  it('emits a verbatim collocation repair block with no expand-to-260 text for a collocation-only repair', () => {
    const { system, user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task2',
      type: 'opinion',
    }, null, {
      repairIssues: ['Rewrite response collocations did not match improved essay: count=3'],
    })

    assert.match(system, /Repair requirements \(collocations\)/u)
    assert.match(system, /copied character-for-character/u)
    assert.doesNotMatch(system, /Repair requirements:/u)
    assert.doesNotMatch(user, /Expand to at least/u)
    assert.doesNotMatch(user, /CRITICAL REPAIR: The previous draft failed structure checks/u)
    assert.match(user, /CRITICAL REPAIR: The previous draft's topicCollocations did not all appear verbatim/u)
  })

  it('emits a slash-wrapped IPA repair block with no expand-to-260 text for a phonetic-only repair', () => {
    const { system, user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task2',
      type: 'opinion',
    }, null, {
      repairIssues: ['Rewrite response schema invalid: topicCollocations.3.phonetic: Phonetic pronunciation must use IPA notation (e.g. /fəˈnet.ɪk/), not English respelling like /WAH-ching/'],
    })

    assert.match(system, /Repair requirements \(phonetic\)/u)
    assert.match(system, /wrapped in exactly one slash pair/u)
    assert.doesNotMatch(system, /Repair requirements:/u)
    assert.doesNotMatch(system, /Repair requirements \(collocations\)/u)
    assert.doesNotMatch(user, /Expand to at least/u)
    assert.doesNotMatch(user, /CRITICAL REPAIR: The previous draft failed structure checks/u)
    assert.match(user, /CRITICAL REPAIR: The previous draft's topicCollocations had an invalid "phonetic" value/u)
    assert.match(user, /wrapped in exactly one slash pair/u)
  })

  it('keeps the expand-to-260 structure guidance for a framework-only repair with no collocation block', () => {
    const { system, user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task2',
      type: 'opinion',
    }, null, {
      repairIssues: ['Rewrite response framework invalid: word_under_min,body_sentence_count'],
    })

    assert.match(system, /Repair requirements:/u)
    assert.doesNotMatch(system, /Repair requirements \(collocations\)/u)
    assert.match(user, /Expand to at least 260 words/u)
    assert.match(user, /CRITICAL REPAIR: The previous draft failed structure checks/u)
    assert.doesNotMatch(user, /topicCollocations did not all appear verbatim/u)
  })

  it('does not request expansion when repairing a word_over_max framework issue', () => {
    const { user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task2',
      type: 'opinion',
    }, null, {
      repairIssues: ['Rewrite response framework invalid: word_over_max'],
    })

    assert.match(user, /CRITICAL REPAIR: The previous draft failed structure checks/u)
    assert.doesNotMatch(user, /Expand to at least 260 words/u)
    assert.match(user, /focus on repairing structure while preserving the same arguments and framework roles/u)
    assert.match(user, /Recount wordCount exactly after repair/u)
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
    assert.match(user, /NEVER use English respelling/u)
    assert.match(user, /kuhm-PEHRZ/u)
    assert.match(user, /Prefer British phonetic pronunciation/u)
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
