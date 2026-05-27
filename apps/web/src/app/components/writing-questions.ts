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

export const FALLBACK_TASK1_QUESTIONS: WritingQuestion[] = [
  {
    id: "fallback-task1-housing",
    task: "task1",
    type: "bar chart",
    title: "Housing tenure chart",
    prompt: "The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011.",
  },
  {
    id: "fallback-task1-recycling",
    task: "task1",
    type: "process",
    title: "Plastic bottle recycling",
    prompt: "The diagram below shows the process of recycling plastic bottles.",
  },
  {
    id: "fallback-task1-museum",
    task: "task1",
    type: "table",
    title: "Museum visitor table",
    prompt: "The table below shows the number of visitors to Ashdown Museum during the year before and after it was refurbished.",
  },
];

export const FALLBACK_TASK2_QUESTIONS: WritingQuestion[] = [
  {
    id: "fallback-task2-technology",
    task: "task2",
    type: "discussion",
    title: "Technology and daily life",
    prompt:
      "Some people believe that technology has made our lives more complex. Others think it has made life easier. Discuss both views and give your opinion.",
  },
  {
    id: "fallback-task2-study-abroad",
    task: "task2",
    type: "advantages and disadvantages",
    title: "Studying abroad",
    prompt:
      "Increasing numbers of students are choosing to study abroad. To what extent do the benefits outweigh the drawbacks?",
  },
  {
    id: "fallback-task2-public-services",
    task: "task2",
    type: "agree or disagree",
    title: "Public services and the arts",
    prompt:
      "Some people think that governments should invest more in public services rather than in the arts. To what extent do you agree or disagree?",
  },
]
