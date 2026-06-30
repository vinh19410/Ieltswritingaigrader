import { alignEssayQuoteToText } from '@writebuddy/contracts'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'

export function computeQuoteAlignmentRate(
  evalCase: GradingEvalCase,
  row: GradingEvalOutputRow,
): number | null {
  const examples = row.parsedOutput?.errors.flatMap((error) => error.examples) ?? []
  if (examples.length === 0) return null
  const aligned = examples.filter((example) => alignEssayQuoteToText(evalCase.essay, example.text)).length
  return aligned / examples.length
}

export function countFeedbackItems(
  row: GradingEvalOutputRow,
  key: 'suggestions' | 'weaknesses',
): number {
  const output = row.parsedOutput
  if (!output) return 0
  return [
    output.taskResponse[key],
    output.coherenceCohesion[key],
    output.lexicalResource[key],
    output.grammaticalRange[key],
  ].reduce((sum, items) => sum + items.length, 0)
}
