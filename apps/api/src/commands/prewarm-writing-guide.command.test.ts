import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PrewarmWritingGuideCommand } from './prewarm-writing-guide.command.js'

function makeCommand() {
  const calls: Array<{ apply: boolean; task?: string }> = []
  const command = new PrewarmWritingGuideCommand({
    prewarmGuides: async (apply: boolean, task?: string) => {
      calls.push({ apply, task })
      return { total: 0, cached: 0, generated: 0, failed: 0, wouldGenerate: 0 }
    },
  } as never)
  return { command, calls }
}

describe('PrewarmWritingGuideCommand', () => {
  const originalNodeEnv = process.env.NODE_ENV

  it('refuses to run with NODE_ENV=production', async () => {
    process.env.NODE_ENV = 'production'
    const { command, calls } = makeCommand()
    await assert.rejects(
      () => command.run([], { apply: true }),
      /local-only tool/u,
    )
    assert.equal(calls.length, 0)
  })

  it('runs the sweep when NODE_ENV is not production', async () => {
    process.env.NODE_ENV = 'development'
    const { command, calls } = makeCommand()
    await command.run([], { apply: true, task: 'task2' })
    assert.deepEqual(calls, [{ apply: true, task: 'task2' }])
  })

  it('runs the sweep when NODE_ENV is unset', async () => {
    delete process.env.NODE_ENV
    const { command, calls } = makeCommand()
    await command.run([], {})
    assert.deepEqual(calls, [{ apply: false, task: undefined }])
  })

  it('restores NODE_ENV after the suite', () => {
    process.env.NODE_ENV = originalNodeEnv
  })
})
