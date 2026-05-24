export type WritingTaskType = "task1" | "task2";

export interface WritingQuestion {
  id: string;
  task: WritingTaskType;
  taskLabel: string;
  type: string;
  typeLabel: string;
  title: string;
  prompt: string;
}

export const WRITING_QUESTIONS: WritingQuestion[] = [
  {
    id: "task1-owned-rented-housing",
    task: "task1",
    taskLabel: "Task 1",
    type: "report",
    typeLabel: "Report",
    title: "Housing tenure chart",
    prompt:
      "The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011.",
  },
  {
    id: "task1-plastic-bottle-recycling",
    task: "task1",
    taskLabel: "Task 1",
    type: "process",
    typeLabel: "Process",
    title: "Plastic bottle recycling",
    prompt: "The diagram below shows the process of recycling plastic bottles.",
  },
  {
    id: "task1-ashdown-museum-visitors",
    task: "task1",
    taskLabel: "Task 1",
    type: "table",
    typeLabel: "Table",
    title: "Museum visitor table",
    prompt:
      "The table below shows the number of visitors to Ashdown Museum during the year before and after it was refurbished.",
  },
  {
    id: "task2-technology-complexity",
    task: "task2",
    taskLabel: "Task 2",
    type: "discussion",
    typeLabel: "Discussion",
    title: "Technology and daily life",
    prompt:
      "Some people believe that technology has made our lives more complex. Others think it has made life easier. Discuss both views and give your opinion.",
  },
  {
    id: "task2-study-abroad",
    task: "task2",
    taskLabel: "Task 2",
    type: "advantages",
    typeLabel: "Advantages/Disadvantages",
    title: "Studying abroad",
    prompt:
      "Increasing numbers of students are choosing to study abroad. To what extent do the benefits outweigh the drawbacks?",
  },
  {
    id: "task2-public-services-arts",
    task: "task2",
    taskLabel: "Task 2",
    type: "opinion",
    typeLabel: "Opinion",
    title: "Public services and the arts",
    prompt:
      "Some people think that governments should invest more in public services rather than in the arts. To what extent do you agree or disagree?",
  },
];

export const TASK_1_QUESTIONS = WRITING_QUESTIONS.filter(
  (question) => question.task === "task1",
);

export const TASK_2_QUESTIONS = WRITING_QUESTIONS.filter(
  (question) => question.task === "task2",
);
