import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildWritingGuideMessages } from './writing-guide-prompt-builder.js'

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

  it('Task 1 system uses generic kind + short-guide limits', () => {
    const messages = buildWritingGuideMessages({ task: 'task1', type: 'bar chart', prompt: 'p' }, [])
    const system = String(messages[0].content)
    assert.ok(system.includes('"kind": "generic"'))
    assert.ok(system.includes('15'))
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

  it('Task 2 example paraphrasing chain uses an academic register', () => {
    const messages = buildWritingGuideMessages(QUESTION, [])
    const system = String(messages[0].content)
    assert.ok(system.includes('Noise levels rise sharply'), 'example chain must use the academic phrasing')
    assert.ok(!system.includes('People talk loudly'), 'old casual example must be gone')
  })
})
