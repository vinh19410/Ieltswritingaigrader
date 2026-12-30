import type { LearnTaskId } from './learn-contracts.js'

/** The five questions learners reword in the first graded task, in the order the answers are sent. */
export const LEARN_PARAPHRASE_PROMPTS = [
  'Many people believe that children should start learning a foreign language at primary school.',
  'In many cities, the number of private cars is increasing every year.',
  'Some people think that the government should spend more money on public libraries.',
  'Nowadays, a lot of young people prefer working from home to working in an office.',
  'Some people say that the best way to solve traffic problems is to make public transport free.',
] as const

export const LEARN_DRAFT_QUESTIONS: Record<LearnTaskId, string> = {
  c1: 'In many cities, the number of private cars is increasing every year. What problems does this cause?',
  c2: 'Some people believe that university education should be free for all students. To what extent do you agree or disagree?',
}
