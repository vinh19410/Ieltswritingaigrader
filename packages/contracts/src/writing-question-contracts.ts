import { z } from 'zod'

export const writingQuestionTaskSchema = z.enum(['task1', 'task2'])
export type WritingQuestionTask = z.infer<typeof writingQuestionTaskSchema>

export const writingQuestionResponseSchema = z.object({
  id: z.string(),
  task: writingQuestionTaskSchema,
  type: z.string(),
  title: z.string(),
  prompt: z.string(),
  imageUrl: z.string().optional(),
  sourceUrl: z.string().optional(),
  tags: z.array(z.string()),
})

export type WritingQuestionResponse = z.infer<typeof writingQuestionResponseSchema>

export const writingQuestionsListResponseSchema = z.object({
  items: z.array(writingQuestionResponseSchema),
  total: z.number(),
})

export type WritingQuestionsListResponse = z.infer<typeof writingQuestionsListResponseSchema>

export const TYPE_LABEL_MAP: Record<string, string> = {
  // Task 1 graph types
  'bar chart': 'Bar Chart',
  'line graph': 'Line Graph',
  'pie chart': 'Pie Chart',
  'table': 'Table',
  'map': 'Map',
  'process': 'Process',
  'mixed': 'Mixed',
  'unknown': 'Other',
  // Task 2 essay types
  'agree or disagree': 'Agree/Disagree',
  'discussion': 'Discussion',
  'causes, problems and solutions': 'Causes & Solutions',
  'advantages and disadvantages': 'Advantages/Disadvantages',
  'two-part question': 'Two-Part Question',
  'positive or negative development': 'Positive/Negative',
}

export function getTypeLabel(type: string): string {
  return TYPE_LABEL_MAP[type] ?? type.charAt(0).toUpperCase() + type.slice(1)
}

export function getTaskLabel(task: WritingQuestionTask): string {
  return task === 'task1' ? 'Task 1' : 'Task 2'
}

export interface WritingGuideItem {
  label: string
  text: string
}

export interface WritingGuideSection {
  title: string
  content: string
  items?: WritingGuideItem[]
}

export interface WritingGuideResponse {
  questionId: string
  sections: WritingGuideSection[]
  generatedAt: string
}
