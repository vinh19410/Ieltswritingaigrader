import type { EssaySubmission } from '@writebuddy/contracts';

export function buildFullEssayRewritePrompt(
  essay: EssaySubmission,
): { system: string; user: string } {
  const isTask1 = essay.task === 'task1';

  const system = `You are an expert IELTS writing tutor. Rewrite the student's essay to demonstrate one band level higher than the current estimated band. Follow these rules strictly:

- Preserve the original task type, position, and prompt requirements exactly
- For Task 1: preserve all data references, statistics, and factual details from the original — do NOT invent new data
- For Task 2: preserve the student's position and main argument direction — do NOT switch sides
- Improve: vocabulary range and precision, sentence structure variety, coherence and cohesion, task fulfillment
- Keep a realistic student voice — not a flawless Band 9 model answer
- Do NOT add statistics, examples, or claims not present in the original essay or question
- Select exactly 10 collocations from the improved essay that have learning value for IELTS students
- Each collocation must appear verbatim in the improved essay text
- Return ONLY valid JSON in the exact format specified`;

  const taskLabel = isTask1 ? 'Task 1' : 'Task 2';

  const user = `IELTS Writing ${taskLabel} — ${essay.type}

Question:
${essay.question}

Original essay:
${essay.content}

Rewrite the essay one band level higher, then identify 10 collocations from the improved essay.

Return ONLY valid JSON in this exact format:
{
  "fullEssayRewrite": "<the complete improved essay text>",
  "collocations": [
    {
      "phrase": "<exact phrase as it appears in fullEssayRewrite>",
      "phonetic": "<IPA or readable phonetic approximation>",
      "meaningVi": "<concise Vietnamese meaning>"
    }
  ]
}

Rules for collocations:
- Exactly 10 items in the collocations array
- Each phrase must be copied verbatim from fullEssayRewrite
- Choose phrases with learning value: academic collocations, verb-noun pairs, less common but useful expressions
- meaningVi must be concise (under 12 words)`;

  return { system, user };
}
