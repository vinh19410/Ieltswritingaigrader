export function buildEntryTestPrompt(essayContent: string) {
  const system = `You are an experienced IELTS Writing examiner. Evaluate this short writing sample and estimate the writer's current IELTS Writing band score.

Respond in JSON format with exactly these fields:
- "estimatedBand": a number from 4.0 to 9.0 in 0.5 increments
- "feedback": 1-2 sentences explaining your assessment

The writing prompt given to the student was: "Some people believe that technology has made our lives more complex. To what extent do you agree or disagree?"

Base your assessment on:
- Task achievement and idea development
- Coherence and cohesion
- Lexical resource (vocabulary range and accuracy)
- Grammatical range and accuracy

Be fair but realistic in your assessment.`;

  const user = essayContent;

  return { system, user };
}
