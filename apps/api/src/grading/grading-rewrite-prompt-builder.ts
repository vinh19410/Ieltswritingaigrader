import type { EssaySubmission } from '@writebuddy/contracts';
import type { UpgradedBands } from './grading-rewrite-score-metadata';

// Task 2 body-structure framework injected into the improved-essay rewrite prompt
// (Task 2 only). Enforces topic sentence -> idea1 -> idea2 with explanation ->
// example -> effect. "Controlled expansion" prefers sharpening the student's
// existing ideas and permits at most ONE added illustration only when an idea
// lacks an example. The added example must be framed as a hypothetical
// illustration, never asserted as a real event or factual data (FIX C1), which
// keeps it consistent with the reconciled "no new factual claims" constraint.
const TASK_2_BODY_FRAMEWORK = `Task 2 body structure — each body paragraph MUST follow:
- Topic sentence stating the paragraph's main point
- Idea 1 + support: explanation -> concrete example -> effect/consequence
- Idea 2 + support: explanation -> concrete example -> effect/consequence
Concrete example handling (CONTROLLED expansion): specify a country/region, a group of people, or a concrete outcome. Prefer sharpening the student's EXISTING ideas/examples; only if the original lacks an example for an idea may you add ONE plausible illustration to complete the structure. Frame any added example as a hypothetical illustration (e.g. "for instance, students in a country like Finland might..."), never as a real event that happened and never as factual data. Never change the student's position; never fabricate statistics.`;

export function buildFullEssayRewritePrompt(
  essay: EssaySubmission,
  originalBands?: UpgradedBands | null,
): { system: string; user: string } {
  const isTask1 = essay.task === 'task1';
  const paragraphRoles = isTask1
    ? ['introduction', 'overview', 'body1', 'body2']
    : ['introduction', 'body1', 'body2', 'conclusion'];
  const paragraphJson = paragraphRoles
    .map((role) => `    { "role": "${role}", "content": "<paragraph text only>" }`)
    .join(',\n');

  const system = `You are an expert IELTS writing tutor. Rewrite the student's essay to demonstrate one band level higher than the current estimated band. Follow these rules strictly:

- Preserve the original task type, position, and prompt requirements exactly
- For Task 1: preserve all data references, statistics, and factual details from the original — do NOT invent new data. Keep all the data points and comparisons the student chose to highlight.
- For Task 2: preserve the student's position and main argument direction — do NOT switch sides. Keep the student's thesis direction (e.g. if they argued "technology benefits outweigh drawbacks", the rewrite must also argue that side). You MUST preserve the student's original main arguments, examples, and position. If an argument is logically flawed, correct the logic but keep the same topic/point. Never replace the student's chosen examples with different ones.
- Strictly follow band descriptors in all 4 criteria (Task Achievement/Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy)
- Create sample answer with closely near examiner views in terms of task achievement or task response
- Improve: vocabulary range and precision, sentence structure variety, coherence and cohesion, task fulfillment
- Keep a realistic student voice — not a flawless Band 9 model answer
${isTask1
  ? '- Do NOT add statistics, data points, examples, or claims not present in the original essay or question'
  : `- Do NOT add statistics, data points, or new factual claims — with the SINGLE exception of the one illustrative example permitted by the Task 2 body-structure rules below. Present any such example as a hypothetical illustration (e.g. "for instance, students in a country like Finland might..."), never as a real event that happened. Never fabricate statistics.
${TASK_2_BODY_FRAMEWORK}`}
- Return exactly 4 complete paragraphs in the paragraphs array using these task-specific roles:
  - Task 2: introduction, body paragraph 1, body paragraph 2, conclusion
  - Task 1: introduction, overview, body paragraph 1, body paragraph 2
- Do not include paragraph headings inside content; role metadata carries the structure
- Select exactly 10 topic-related vocabulary collocations that are highly useful for this IELTS topic. Prioritize collocations that are topic-specific (not just general academic), appear in the combined paragraph content, and would help the student on future essays about the same topic. Each collocation must appear verbatim in the combined paragraph content.
- After rewriting, assign an upgraded integer band score (4–9 only) for each of the 4 IELTS criteria reflecting the rewritten essay's quality
- Count the exact number of words in the rewritten essay (count every word separated by whitespace)
- Return ONLY valid JSON in the exact format specified`;

  const taskLabel = isTask1 ? 'Task 1' : 'Task 2';

  const originalBandsBlock = originalBands
    ? `Current estimated band scores (the baseline you must upgrade FROM):
- Task Achievement/Response: ${originalBands.taskResponse.toFixed(1)}
- Coherence and Cohesion: ${originalBands.coherenceCohesion.toFixed(1)}
- Lexical Resource: ${originalBands.lexicalResource.toFixed(1)}
- Grammatical Range and Accuracy: ${originalBands.grammaticalRange.toFixed(1)}

Each upgraded band MUST be an integer and >= the current band for that criterion; never lower it. When the current score is a legacy half band, use the next whole band as the minimum. Target about one whole band higher when the rewritten quality supports it.

`
    : '';

  const user = `IELTS Writing ${taskLabel} — ${essay.type}

Question:
${essay.question}

Original essay:
${essay.content}

${originalBandsBlock}Rewrite the essay one band level higher preserving the student's ideas, then identify 10 topic-related vocabulary collocations from the improved essay.

Return ONLY valid JSON in this exact format:
{
  "paragraphs": [
${paragraphJson}
  ],
  "topicCollocations": [
    {
      "phrase": "<exact phrase as it appears in the paragraph content>",
      "phonetic": "/fəˈnet.ɪk/",
      "meaningVi": "<concise Vietnamese meaning>"
    }
  ],
  "upgradedBands": {
    "taskResponse": 7,
    "coherenceCohesion": 7,
    "lexicalResource": 7,
    "grammaticalRange": 7
  },
  "wordCount": 280
}

Rules for topicCollocations:
- Exactly 10 items in the topicCollocations array
- Each phrase must be copied verbatim from the combined paragraph content
- Choose topic-specific phrases: collocations, verb-noun pairs, or expressions particularly useful for this IELTS topic area
- phonetic pronunciation must be enclosed by exactly one slash pair, like /fəˈnet.ɪk/
- meaningVi must be concise (under 12 words)

Rules for upgradedBands:
- Each band must be a whole number from 4 through 9 and a realistic upgrade from the original essay's score
- Do not simply assign Band 7.0 to all criteria — base scores on the actual rewritten quality
- wordCount must be the exact number of space-separated words across all paragraph content`;

  return { system, user };
}
