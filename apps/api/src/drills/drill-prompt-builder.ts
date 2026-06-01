import type { DrillType } from '@ielts-writing-ai-grader/contracts';

interface ErrorExample {
  text: string;
  correction: string;
  explanation: string;
}

interface DrillPrompt {
  system: string;
  user: string;
}

const DIFFICULTY_LABELS: Record<number, string> = {
  1: 'Basic (Band 4-5 level)',
  2: 'Elementary (Band 5-5.5 level)',
  3: 'Intermediate (Band 6-6.5 level)',
  4: 'Upper-Intermediate (Band 7-7.5 level)',
  5: 'Advanced (Band 8+ level)',
};

const TYPE_INSTRUCTIONS: Record<DrillType, string> = {
  mcq: `Multiple Choice Question (MCQ):
- "prompt": the question stem
- "options": array of exactly 4 answer choices (strings)
- "correctAnswer": the exact text of the correct option
- "explanation": why the correct answer is right and others are wrong`,
  fill_blank: `Fill in the Blank:
- "prompt": a sentence with exactly one blank marked as "___"
- "options": null or omit
- "correctAnswer": the word or phrase that fills the blank
- "explanation": why this word/phrase is correct in context`,
  error_correction: `Error Correction:
- "prompt": a sentence containing a grammatical or vocabulary error
- "options": null or omit
- "correctAnswer": the full corrected sentence
- "explanation": what the error was and why the correction is needed`,
};

export function buildDrillGenerationPrompt(
  category: string,
  errorExamples: ErrorExample[],
  difficulty: number,
  types: DrillType[],
): DrillPrompt {
  const diffLabel = DIFFICULTY_LABELS[difficulty] ?? DIFFICULTY_LABELS[3];
  const typeInstructions = types.map((t) => TYPE_INSTRUCTIONS[t]).join('\n\n');

  const system = `You are an IELTS writing skills trainer. Generate practice exercises that help students improve their writing by targeting specific error patterns.

Rules:
- Generate exercises at difficulty: ${diffLabel}
- Each exercise must be self-contained and clearly worded
- Use IELTS-appropriate academic English contexts
- Vary sentence topics (education, environment, technology, health, society)
- Output valid JSON only — no markdown, no extra text

Output format: a JSON object with a "questions" array. Each question object has:
- "type": one of ${types.map((t) => `"${t}"`).join(', ')}
- "category": "${category}"
- "difficulty": ${difficulty}
- Plus type-specific fields:

${typeInstructions}`;

  const examplesText = errorExamples
    .slice(0, 5)
    .map((e, i) => `${i + 1}. Error: "${e.text}" → Correction: "${e.correction}" (${e.explanation})`)
    .join('\n');

  const user = `Generate 5 practice exercises for the error category "${category}".

Here are real examples of this error type from a student's essay:
${examplesText}

Generate a mix of these types: ${types.join(', ')}.
Return JSON with a "questions" array containing exactly 5 exercises.`;

  return { system, user };
}
