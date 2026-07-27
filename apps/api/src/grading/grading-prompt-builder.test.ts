import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildGradingPrompt } from './grading-prompt-builder'
import { TASK1_ERROR_TAXONOMY } from '../ielts-writing-framework/task1-error-taxonomy'

const TAXONOMY_OPEN = '=== TASK 1 ERROR TAXONOMY ==='
const TAXONOMY_CLOSE = '=== END TASK 1 ERROR TAXONOMY ==='

function task1System(): string {
  return buildGradingPrompt('task1', 'bar chart', 'Question?', 'Essay content').system
}

function task2System(): string {
  return buildGradingPrompt('task2', 'opinion', 'Question?', 'Essay content').system
}

describe('buildGradingPrompt', () => {
  describe('task 1 error taxonomy block', () => {
    it('wraps the taxonomy in delimiters', () => {
      const system = task1System()
      assert(system.includes(TAXONOMY_OPEN))
      assert(system.includes(TAXONOMY_CLOSE))
      assert(system.indexOf(TAXONOMY_OPEN) < system.indexOf(TAXONOMY_CLOSE))
    })

    it('carries every taxonomy entry so the module stays the only error-type list', () => {
      const system = task1System()
      const block = system.slice(
        system.indexOf(TAXONOMY_OPEN),
        system.indexOf(TAXONOMY_CLOSE) + TAXONOMY_CLOSE.length,
      )

      for (const entry of TASK1_ERROR_TAXONOMY) {
        assert(block.includes(entry.code), `missing code ${entry.code}`)
        assert(block.includes(entry.viLabel), `missing label for ${entry.code}`)
        assert(block.includes(entry.criterion), `missing criterion for ${entry.code}`)
        assert(block.includes(entry.defaultSeverity), `missing severity for ${entry.code}`)
        assert(block.includes(entry.descriptorAnchor), `missing descriptor anchor for ${entry.code}`)
      }
    })

    it('lists each entry under its own criterion heading', () => {
      const system = task1System()
      const block = system.slice(system.indexOf(TAXONOMY_OPEN), system.indexOf(TAXONOMY_CLOSE))

      for (const entry of TASK1_ERROR_TAXONOMY) {
        const headingIndex = block.indexOf(`## ${entry.criterion}`)
        assert(headingIndex >= 0, `missing heading for ${entry.criterion}`)
        assert(
          block.indexOf(entry.code, headingIndex) > headingIndex,
          `${entry.code} is not listed under ${entry.criterion}`,
        )
      }
    })
  })

  describe('task 2 isolation', () => {
    it('omits the task 1 taxonomy entirely', () => {
      const system = task2System()
      assert(!system.includes(TAXONOMY_OPEN))
      assert(!system.includes(TAXONOMY_CLOSE))
    })

    it('keeps the pre-taxonomy spacing before the sub-criteria header', () => {
      // Spacing a task 2 prompt had before the taxonomy block existed: the error
      // quality rules end in a newline, then the template's own blank line.
      assert(task2System().includes('\n\n\n=== SUB-CRITERIA KEYS ==='))
    })

    it('keeps the surrounding rubric sections intact', () => {
      const system = task2System()
      assert(system.includes('=== OFFICIAL BAND DESCRIPTORS ==='))
      assert(system.includes('=== END BAND DESCRIPTORS ==='))
      assert(system.includes('=== SUB-CRITERIA KEYS ==='))
    })
  })

  describe('json output contract', () => {
    it('still demands raw JSON for both tasks', () => {
      assert(task1System().includes('Return ONLY valid JSON'))
      assert(task2System().includes('Return ONLY valid JSON'))
    })

    it('asks task 1 for errorType and severity on every error example', () => {
      const system = task1System()
      assert(system.includes('"errorType": "SVA"'))
      assert(system.includes('"severity": "critical"'))
      assert(
        system.includes(
          'every error example MUST include "errorType" (taxonomy code) and "severity"',
        ),
      )
    })

    it('does not require task 2 errorType/severity emission rules', () => {
      const system = task2System()
      assert(!system.includes('every error example MUST include "errorType"'))
      assert(system.includes('"errorType": "<optional for Task 2>"'))
    })
  })
})
