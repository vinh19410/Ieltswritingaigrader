import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  gradingEvalOutputRowSchema,
  type GradingEvalOutputRow,
} from './grading-eval-contracts'

export async function writeGradingEvalOutputRows(
  outputPath: string,
  rows: GradingEvalOutputRow[],
): Promise<void> {
  await mkdir(dirname(outputPath), { recursive: true })
  const content = rows.map((row) => JSON.stringify(row)).join('\n')
  await writeFile(outputPath, `${content}\n`, 'utf8')
}

export async function readGradingEvalOutputRows(
  inputPath: string,
): Promise<GradingEvalOutputRow[]> {
  const fileContent = await readFile(inputPath, 'utf8')
  const rows: GradingEvalOutputRow[] = []

  fileContent.split(/\r?\n/u).forEach((line, index) => {
    if (!line.trim()) return
    const parsed = gradingEvalOutputRowSchema.safeParse(JSON.parse(line))
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const path = issue?.path.join('.') || '<root>'
      const message = issue?.message || 'invalid row'
      throw new Error(`Invalid eval output row ${index + 1} at ${path}: ${message}`)
    }
    rows.push(parsed.data)
  })

  return rows
}
