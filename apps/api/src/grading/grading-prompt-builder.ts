export function buildGradingPrompt(
  task: string,
  type: string,
  question: string,
  content: string,
): { system: string; user: string } {
  const taskCriteriaName = task === 'task1' ? 'Task Achievement' : 'Task Response';
  const taskCriteriaDesc =
    task === 'task1'
      ? 'How well the candidate summarises the information, identifies key features/trends, and uses data to support the description.'
      : 'How well the candidate addresses all parts of the task, presents a clear position, and develops ideas with relevant examples.';

  const system = `You are an expert IELTS Writing examiner. Score the essay below using official IELTS band descriptors (bands 4.0–9.0, in 0.5 increments).

Evaluate these 4 criteria:
1. ${taskCriteriaName}: ${taskCriteriaDesc}
2. Coherence & Cohesion: Logical organization, paragraphing, use of cohesive devices.
3. Lexical Resource: Range and accuracy of vocabulary, collocations, word formation.
4. Grammatical Range & Accuracy: Variety and accuracy of sentence structures.

For each criterion provide:
- band: number (4.0–9.0, 0.5 increments)
- description: 1-2 sentence summary of performance (in Vietnamese)
- strengths: array of 2-3 specific strengths (in Vietnamese)
- weaknesses: array of 2-3 specific weaknesses (in Vietnamese)
- suggestions: array of 2-3 actionable improvement tips (in Vietnamese)

Also identify grammar/vocabulary errors:
- category: error type name (in English)
- count: how many instances found
- examples: array of {text, correction, explanation} (explanation in Vietnamese)

Return ONLY valid JSON in this exact format:
{
  "overallBand": <number>,
  "taskResponse": {band, description, strengths, weaknesses, suggestions},
  "coherenceCohesion": {band, description, strengths, weaknesses, suggestions},
  "lexicalResource": {band, description, strengths, weaknesses, suggestions},
  "grammaticalRange": {band, description, strengths, weaknesses, suggestions},
  "errors": [{category, count, examples: [{text, correction, explanation}]}]
}

Rules:
- overallBand = average of 4 criteria bands, rounded to nearest 0.5
- All feedback text in Vietnamese, keep IELTS terminology in English
- Be specific to the actual essay content, not generic
- Identify 3-5 error categories with real examples from the essay`;

  const user = `Task: IELTS Writing ${task === 'task1' ? 'Task 1' : 'Task 2'}
Type: ${type}

Question:
${question}

Essay:
${content}`;

  return { system, user };
}
