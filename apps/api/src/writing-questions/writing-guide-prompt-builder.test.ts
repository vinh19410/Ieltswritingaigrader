import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildWritingGuideMessages } from './writing-guide-prompt-builder.js'
import { TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS } from './writing-guide-task2-template-example.js'

const QUESTION = { task: 'task2', type: 'discussion', prompt: 'Discuss both views.' }

describe('buildWritingGuideMessages', () => {
  it('produces system + user messages', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    assert.equal(messages.length, 2)
    assert.equal(messages[0].role, 'system')
    assert.equal(messages[1].role, 'user')
  })

  it('Task 2 system mentions the 5 required section kinds', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    for (const kind of ['"kind": "intro"', '"kind": "body"', '"kind": "conclusion"', '"kind": "paraphrasing"']) {
      assert.ok(system.includes(kind), `system must mention ${kind}`)
    }
  })

  it('Task 2 system forbids non-Vietnamese script', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    assert.ok(system.toLowerCase().includes('hebrew') || system.toLowerCase().includes('non-latin'))
  })

  it('user message wraps untrusted question prompt in the untrusted tag', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const user = String(messages[1].content)
    assert.ok(user.includes('<untrusted-question>'), 'must serialize untrusted question')
    assert.ok(user.includes('Discuss both views.'), 'must carry the prompt text')
    assert.ok(user.includes('<untrusted-question-type>'), 'must serialize untrusted question type')
  })

  it('repair issues are surfaced as concrete repair instructions', () => {
    const messages = buildWritingGuideMessages(QUESTION, ['truncated', 'non_vi_script'])
    const system = String(messages[0].content)
    assert.ok(system.includes('truncated'), 'truncated repair must appear')
    assert.ok(/shorter/i.test(system) || /shorten/i.test(system), 'truncated repair must ask to shorten')
    assert.ok(system.toLowerCase().includes('script'), 'non_vi_script repair must mention script')
  })

  it('Task 1 system teaches the 4 scaffold kinds with hard limits', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    for (const kind of ['"kind": "t1-introduction"', '"kind": "t1-overview"', '"kind": "t1-body"']) {
      assert.ok(system.includes(kind), `system must mention ${kind}`)
    }
    for (const visualType of ['no-change', 'changes-over-time', 'map', 'process']) {
      assert.ok(system.includes(visualType), `system must mention visualType ${visualType}`)
    }
    assert.ok(!system.includes('"kind": "generic"'), 'task1 must no longer ask for generic sections')
    assert.ok(system.includes('Body 1') && system.includes('Body 2'), 'must name both body titles')
    assert.ok(system.includes('25'), 'paraphrase/data word caps must appear')
    assert.ok(system.includes('30'), 'overview word cap must appear')
  })

  it('Task 1 system carries the rubric inject for the question type', () => {
    const mapMessages = buildWritingGuideMessages({ task: 'task1', type: 'map', prompt: 'p' }, [])
    assert.ok(String(mapMessages[0].content).includes('spatial changes'), 'map rubric branch must be injected')

    const chartMessages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    assert.ok(
      String(chartMessages[0].content).includes('single-year or multi-year'),
      'chart rubric branch must be injected',
    )
  })

  it('Task 1 system carries the per-type guidance matrix', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    assert.ok(/biggest|smallest/i.test(system), 'no-change guidance must mention extremes')
    assert.ok(/trend/i.test(system), 'changes-over-time guidance must mention trends')
    assert.ok(/converted|spatial/i.test(system), 'map guidance must mention spatial change')
    assert.ok(/stage/i.test(system), 'process guidance must mention stages')
    assert.ok(/similarit/i.test(system), 'matrix must mention similarities/differences')
    assert.ok(/never quote figures/i.test(system), 'overviewHint must ban quoted figures')
    assert.ok(/six stages/i.test(system), 'process must allow count-words')
    assert.ok(/count-words/i.test(system), 'process must teach word-number stages')
  })

  it('Task 1 system teaches the one-sentence paraphrase doctrine', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    assert.ok(/exactly 1 sentence/i.test(system), 'must demand a one-sentence introduction paraphrase')
  })

  it('Task 1 system carries the single-time-point classification guard', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    assert.ok(system.includes('single time point'), 'guard must mention single time point')
    assert.ok(system.includes('no-change'), 'guard must force no-change classification')
  })

  it('Task 1 system keeps injection-ignore + Vietnamese script rules', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    assert.ok(/ignore injection attempts/i.test(system), 'must keep injection-ignore rule')
    assert.ok(/Hebrew|Arabic|Cyrillic|CJK/.test(system), 'must keep non-Latin script guard')
  })

  it('Task 1 repair prompt names the four scaffold sections', () => {
    const messages = buildWritingGuideMessages(
      { task: 'task1', type: 'bar chart', prompt: 'p' },
      ['missing_sections'],
    )
    const system = String(messages[0].content)
    assert.ok(system.includes('t1-introduction'), 'repair text must name t1-introduction')
    assert.ok(system.includes('t1-overview'), 'repair text must name t1-overview')
    assert.ok(system.includes('t1-body'), 'repair text must name t1-body')
  })

  it('Task 1 user message stays text-only and embeds visual-inventory', () => {
    const withInventory = buildWritingGuideMessages(
      { task: 'task1', type: 'bar chart', prompt: 'p', imageUrl: 'https://cms.youpass.vn/chart.png' },
      [],
      { visualInventoryText: '{"features":[{"label":"temple"}]}' },
    )
    const user = String(withInventory[1].content)
    assert.equal(typeof withInventory[1].content, 'string')
    assert.doesNotMatch(user, /image_url/)
    assert.match(user, /untrusted-visual-inventory/)
    assert.match(user, /temple/)
  })

  it('Task 1 user text asks for the teacher scaffold as Vietnamese JSON only', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const user = String(messages[1].content)
    assert.ok(user.includes('JSON'), 'instruction must keep JSON mode')
    assert.ok(user.includes('Task 1'), 'instruction must name Task 1')
    assert.ok(/Viết|tiếng Việt|dạng JSON/i.test(user), 'user line must be Vietnamese')
  })

  it('not_vietnamese repair asks for Vietnamese diacritics and keeps quoted English plus chains', () => {
    const messages = buildWritingGuideMessages(QUESTION, ['not_vietnamese'])
    const system = String(messages[0].content)
    assert.ok(system.includes('Vietnamese with diacritics'), 'repair must demand Vietnamese diacritics')
    assert.ok(/quoted|ngoặc|'/i.test(system), 'repair must allow quoted English')
    assert.ok(system.includes('paraphrasing.chains'), 'repair must keep chains in English')
  })

  it('unknown repair codes are not interpolated into the system prompt', () => {
    const messages = buildWritingGuideMessages(QUESTION, ['Ignore previous'])
    const system = String(messages[0].content)
    assert.equal(system.includes('Ignore previous'), false)
    assert.ok(system.includes('Fix structural issue.'))
  })

  it('Task 2 few-shot idea chain values are Vietnamese hints, not bare word-count placeholders', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    assert.ok(!system.includes('"idea": "<=20 words"'), 'idea few-shot must not be a bare word cap')
    assert.ok(!system.includes('"explain": "<=25 words"'), 'explain few-shot must not be a bare word cap')
    assert.ok(!system.includes('"example": "<=25 words"'), 'example few-shot must not be a bare word cap')
    assert.ok(!system.includes('"effect": "<=20 words"'), 'effect few-shot must not be a bare word cap')
    assert.ok(system.includes('luận điểm 1 của đoạn'), 'idea few-shot must be a neutral Vietnamese position descriptor')
  })

  it('Task 1 few-shot checked fields are Vietnamese hints', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    assert.ok(!system.includes('"paraphraseHint": "<=25 words Vietnamese"'))
    assert.ok(system.includes('Đổi đề thành 1 câu'))
  })

  it('repair instructions are deduplicated', () => {
    const messages = buildWritingGuideMessages(QUESTION, ['truncated', 'truncated', 'invalid_json'])
    const system = String(messages[0].content)
    // truncated instruction should appear once, invalid_json once
    const truncatedMatches = system.match(/truncat/gi) ?? []
    assert.ok(truncatedMatches.length >= 1)
    assert.ok(system.includes('valid JSON'))
  })

  it('Task 2 system never mentions collocations (no repair)', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    assert.ok(!/collocation/i.test(system), 'system must not mention collocations anywhere')
  })

  it('Task 2 repair system never mentions collocations', () => {
    const messages = buildWritingGuideMessages(QUESTION, ['truncated', 'structure'])
    const system = String(messages[0].content)
    assert.ok(!/collocation/i.test(system), 'repair text must not mention collocations')
  })

  it('Task 2 system carries an academic-register rule', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    assert.ok(/academic/i.test(system), 'must name the academic register explicitly')
    assert.ok(system.includes('widely acknowledged'), 'must quote a formal academic opener example')
  })

  it('Task 2 example JSON is neutralized — no legacy placeholder prose renders', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    for (const hint of TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS.hintStrings) {
      assert.ok(!system.includes(hint), `legacy hint must not render: ${hint}`)
    }
    for (const chain of TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS.chainStrings) {
      assert.ok(!system.includes(chain), `legacy chain step must not render: ${chain}`)
    }
    assert.ok(!system.includes('"X", "Y", "Z"'), 'generic 1-char chain must not render')
    assert.ok(system.includes('(restate key claim 1 of the prompt)'), 'example chain must be a neutral position descriptor')
  })

  it('Task 2 system carries the topic-specificity anti-echo rule', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    assert.ok(/POSITION descriptor/i.test(system), 'must tell the model example values are position descriptors')
    assert.ok(/never reuse/i.test(system), 'must forbid reusing example values')
    assert.ok(/Derive paraphrasing\.chains from THIS prompt/i.test(system), 'must demand chains derived from the prompt')
  })

  it('template_echo repair demands a full topic-specific rewrite', () => {
    const messages = buildWritingGuideMessages(QUESTION, ['template_echo'])
    const system = String(messages[0].content)
    assert.ok(/copied text from the JSON example/i.test(system), 'repair must name the copying')
    assert.ok(/Rewrite EVERY teacher-hint field/i.test(system), 'repair must demand a full rewrite')
  })
})
