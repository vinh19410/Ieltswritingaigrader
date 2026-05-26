import type { WritingQuestionTask } from '@ielts-writing-ai-grader/contracts'

export type WritingTaskType = WritingQuestionTask

export interface WritingQuestion {
  id: string
  task: WritingTaskType
  type: string
  title: string
  prompt: string
  imageUrl?: string
  sourceUrl?: string
  tags?: string[]
}

export const TASK_2_QUESTIONS: WritingQuestion[] = [
  {
    id: "task2-technology-complexity",
    task: "task2",
    type: "discussion",
    title: "Technology and daily life",
    prompt:
      "Some people believe that technology has made our lives more complex. Others think it has made life easier. Discuss both views and give your opinion.",
  },
  {
    id: "task2-study-abroad",
    task: "task2",
    type: "advantages",
    title: "Studying abroad",
    prompt:
      "Increasing numbers of students are choosing to study abroad. To what extent do the benefits outweigh the drawbacks?",
  },
  {
    id: "task2-public-services-arts",
    task: "task2",
    type: "opinion",
    title: "Public services and the arts",
    prompt:
      "Some people think that governments should invest more in public services rather than in the arts. To what extent do you agree or disagree?",
  },
]
