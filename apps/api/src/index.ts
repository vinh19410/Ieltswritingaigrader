import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import {
  createPlaceholderGradingResponse,
  gradingRequestSchema,
} from '@ielts-writing-ai-grader/contracts'

const app = new Hono()

app.get('/health', (c) =>
  c.json({
    ok: true,
    service: 'ielts-writing-ai-grader-api',
  }),
)

app.post('/grading', async (c) => {
  const body = await c.req.json<unknown>().catch(() => null)
  const parsed = gradingRequestSchema.safeParse(body)

  if (!parsed.success) {
    return c.json(
      {
        issues: parsed.error.flatten(),
        message: 'Invalid grading request',
        ok: false,
      },
      400,
    )
  }

  return c.json(createPlaceholderGradingResponse(parsed.data), 202)
})

const port = Number(process.env.PORT ?? 9001)

serve({
  fetch: app.fetch,
  port,
})

console.log(`API listening on http://localhost:${port}`)

export default app
