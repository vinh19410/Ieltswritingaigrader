const TASK_RESPONSE_DESCRIPTORS = `
Band 9: Fully addresses all parts of the task; presents a fully developed position in answer to the question with relevant, fully extended and well supported ideas.
Band 8: Sufficiently addresses all parts of the task; presents a well-developed response to the question with relevant, extended and supported ideas.
Band 7: Addresses all parts of the task; presents a clear position throughout the response; presents, extends and supports main ideas, but there may be a tendency to over-generalise and/or supporting ideas may lack focus.
Band 6: Addresses all parts of the task although some parts may be more fully covered than others; presents a relevant position although the conclusions may become unclear or repetitive; presents relevant main ideas but some may be inadequately developed/unclear.
Band 5: Addresses the task only partially; the format may be inappropriate in places; expresses a position but the development is not always clear and there may be no conclusions drawn; presents some main ideas but these are limited and not sufficiently developed; there may be irrelevant detail.
Band 4: Responds to the task only in a minimal way or the answer is tangential; the format may be inappropriate; presents a position but this is unclear; presents some main ideas but these are difficult to identify and may be repetitive, irrelevant or not well supported.`;

const TASK_ACHIEVEMENT_DESCRIPTORS = `
Band 9: Fully satisfies all the requirements of the task; clearly presents a fully developed response.
Band 8: Covers all requirements of the task sufficiently; presents, highlights and illustrates key features/bullet points clearly and appropriately.
Band 7: Covers the requirements of the task; presents a clear overview of main trends, differences or stages; clearly presents and highlights key features/bullet points but could be more fully extended.
Band 6: Addresses the requirements of the task; presents an overview with information appropriately selected; presents and adequately highlights key features/bullet points but details may be irrelevant, inappropriate or inaccurate.
Band 5: Generally addresses the task; the format may be inappropriate in places; recounts detail mechanically with no clear overview; there may be no data to support the description; may focus on a detail rather than the key features.
Band 4: Attempts to address the task but does not cover all key features/bullet points; the format may be inappropriate; may confuse key features/bullet points with detail; parts may be unclear, irrelevant, repetitive or inaccurate.`;

const COHERENCE_COHESION_DESCRIPTORS = `
Band 9: Uses cohesion in such a way that it attracts no attention; skilfully manages paragraphing.
Band 8: Sequences information and ideas logically; manages all aspects of cohesion well; uses paragraphing sufficiently and appropriately.
Band 7: Logically organises information and ideas; there is clear progression throughout; uses a range of cohesive devices appropriately although there may be some under-/over-use; presents a clear central topic within each paragraph.
Band 6: Arranges information and ideas coherently and there is a clear overall progression; uses cohesive devices effectively, but cohesion within and/or between sentences may be faulty or mechanical; may not always use referencing clearly or appropriately.
Band 5: Presents information with some organisation but there may be a lack of overall progression; makes inadequate, inaccurate or over-use of cohesive devices; may be repetitive because of lack of referencing and substitution.
Band 4: Presents information and ideas but these are not arranged coherently and there is no clear progression in the response; uses some basic cohesive devices but these may be inaccurate or repetitive.`;

const LEXICAL_RESOURCE_DESCRIPTORS = `
Band 9: Uses a wide range of vocabulary with very natural and sophisticated control of lexical features; rare minor errors occur only as 'slips'.
Band 8: Uses a wide range of vocabulary fluently and flexibly to convey precise meanings; skilfully uses uncommon lexical items but there may be occasional inaccuracies in word choice and collocation; produces rare errors in spelling and/or word formation.
Band 7: Uses a sufficient range of vocabulary to allow some flexibility and precision; uses less common lexical items with some awareness of style and collocation; may produce occasional errors in word choice, spelling and/or word formation.
Band 6: Uses an adequate range of vocabulary for the task; attempts to use less common vocabulary but with some inaccuracy; makes some errors in spelling and/or word formation, but they do not impede communication.
Band 5: Uses a limited range of vocabulary, but this is minimally adequate for the task; may make noticeable errors in spelling and/or word formation that may cause some difficulty for the reader.
Band 4: Uses only basic vocabulary which may be used repetitively or which may be inappropriate for the task; has limited control of word formation and/or spelling; errors may cause strain for the reader.`;

const GRAMMATICAL_RANGE_DESCRIPTORS = `
Band 9: Uses a wide range of structures with full flexibility and accuracy; rare minor errors occur only as 'slips'.
Band 8: Uses a wide range of structures; the majority of sentences are error-free; makes only very occasional errors or inappropriacies.
Band 7: Uses a variety of complex structures; produces frequent error-free sentences; has good control of grammar and punctuation but may make a few errors.
Band 6: Uses a mix of simple and complex sentence forms; makes some errors in grammar and punctuation but they rarely reduce communication.
Band 5: Uses only a limited range of structures; attempts complex sentences but these tend to be less accurate than simple sentences; may make frequent grammatical errors and punctuation may be faulty; errors can cause some difficulty for the reader.
Band 4: Uses only a very limited range of structures with only rare use of subordinate clauses; some structures are accurate but errors predominate, and punctuation is often faulty.`;

const SCORING_CALIBRATION_RULES = `
STRICT SCORING CALIBRATION — YOU MUST FOLLOW THESE RULES:

1. MATCH AGAINST DESCRIPTORS LITERALLY: For each criterion, compare the essay against EACH band level descriptor above. Award the band whose descriptor BEST matches the essay. Do NOT award a higher band unless the essay CLEARLY meets that level's requirements.

2. BAND 8-9 IS EXCEPTIONAL: Band 8 requires "the majority of sentences are error-free" and "wide range of structures/vocabulary used fluently and flexibly." Band 9 requires near-perfect control. Most essays do NOT reach band 8.

3. BAND 6 IS THE TYPICAL COMPETENT LEVEL: A band 6 essay "addresses all parts" but with uneven development, uses "adequate" vocabulary with "some inaccuracy", and has "a mix of simple and complex forms" with "some errors." This is the most common band for university-level non-native writers.

4. KEY DIFFERENTIATORS — pay close attention:
   - Band 6 "attempts" less common vocabulary → Band 7 uses it "with some awareness of style" → Band 8 uses it "skilfully"
   - Band 6 has "some errors that rarely reduce communication" → Band 7 has "a few errors" → Band 8 has "very occasional errors"
   - Band 6 ideas "may be inadequately developed" → Band 7 ideas "may lack focus" → Band 8 ideas are "well-developed"
   - Band 6 cohesion "may be faulty or mechanical" → Band 7 is "appropriate with some under-/over-use" → Band 8 "manages all aspects well"

5. SCORE CONSERVATIVELY: When in doubt between two bands, award the LOWER band. It is better to under-score slightly than to inflate. A real IELTS examiner would not give benefit of the doubt.

6. ERROR DENSITY MATTERS:
   - If you find more than 5-6 grammatical errors per 250 words → likely band 6 or below for grammar
   - If vocabulary is repetitive or mostly common words → likely band 6 or below for lexical
   - If ideas are stated but not extended with examples/explanation → likely band 6 for task response

7. HALF BANDS (e.g., 6.5): Award 6.5 when the essay clearly exceeds band 6 descriptors in some aspects but does not fully meet band 7 descriptors across the board.`;

export function buildGradingPrompt(
  task: string,
  type: string,
  question: string,
  content: string,
): { system: string; user: string } {
  const isTask1 = task === 'task1';
  const taskCriteriaName = isTask1 ? 'Task Achievement' : 'Task Response';
  const taskCriteriaDescriptors = isTask1
    ? TASK_ACHIEVEMENT_DESCRIPTORS
    : TASK_RESPONSE_DESCRIPTORS;

  const system = `You are a strict IELTS Writing examiner. Score the essay using the OFFICIAL IELTS band descriptors provided below. You must match the essay against these descriptors precisely.

=== OFFICIAL BAND DESCRIPTORS ===

## ${taskCriteriaName}
${taskCriteriaDescriptors}

## Coherence & Cohesion
${COHERENCE_COHESION_DESCRIPTORS}

## Lexical Resource
${LEXICAL_RESOURCE_DESCRIPTORS}

## Grammatical Range & Accuracy
${GRAMMATICAL_RANGE_DESCRIPTORS}

=== END BAND DESCRIPTORS ===

${SCORING_CALIBRATION_RULES}

For each criterion provide:
- band: number (4.0–9.0, 0.5 increments)
- description: 1 short sentence justification referencing the matching band descriptor (in Vietnamese)
- strengths: exactly 2 specific strengths with examples from the essay (in Vietnamese)
- weaknesses: exactly 2 specific weaknesses with examples from the essay (in Vietnamese)
- suggestions: exactly 2 actionable improvement tips (in Vietnamese)

Also identify grammar/vocabulary errors:
- category: error type name (in English)
- count: how many instances found
- examples: array of {"text", "correction", "explanation"} (explanation in Vietnamese)
- text MUST be copied verbatim from the Essay section as one contiguous substring
- Do not use ellipses, paraphrases, rewritten wording, or text copied only from the Question

Return ONLY valid JSON in this exact format:
{
  "overallBand": <number>,
  "taskResponse": {
    "band": <number>,
    "description": "<Vietnamese sentence>",
    "strengths": ["<Vietnamese string>", "<Vietnamese string>"],
    "weaknesses": ["<Vietnamese string>", "<Vietnamese string>"],
    "suggestions": ["<Vietnamese string>", "<Vietnamese string>"]
  },
  "coherenceCohesion": {
    "band": <number>,
    "description": "<Vietnamese sentence>",
    "strengths": ["<Vietnamese string>", "<Vietnamese string>"],
    "weaknesses": ["<Vietnamese string>", "<Vietnamese string>"],
    "suggestions": ["<Vietnamese string>", "<Vietnamese string>"]
  },
  "lexicalResource": {
    "band": <number>,
    "description": "<Vietnamese sentence>",
    "strengths": ["<Vietnamese string>", "<Vietnamese string>"],
    "weaknesses": ["<Vietnamese string>", "<Vietnamese string>"],
    "suggestions": ["<Vietnamese string>", "<Vietnamese string>"]
  },
  "grammaticalRange": {
    "band": <number>,
    "description": "<Vietnamese sentence>",
    "strengths": ["<Vietnamese string>", "<Vietnamese string>"],
    "weaknesses": ["<Vietnamese string>", "<Vietnamese string>"],
    "suggestions": ["<Vietnamese string>", "<Vietnamese string>"]
  },
  "errors": [
    {
      "category": "<English category>",
      "count": <integer>,
      "examples": [
        {
          "text": "<exact contiguous quote copied from the essay>",
          "correction": "<corrected phrase>",
          "explanation": "<Vietnamese sentence>"
        }
      ]
    }
  ]
}

Rules:
- overallBand = average of 4 criteria bands, rounded to nearest 0.5
- All feedback text in Vietnamese, keep IELTS terminology in English
- Be specific — cite actual phrases/sentences from the essay as evidence
- Keep each description under 35 words
- Keep every strengths/weaknesses/suggestions item under 20 words
- Identify all significant error categories found, with maximum 1 example each
- Keep quoted essay text under 18 words per error example
- Every error example text must preserve the essay's original casing, punctuation, and wording
- REMEMBER: Score conservatively. Most essays are band 5.5-6.5.`;

  const user = `Task: IELTS Writing ${isTask1 ? 'Task 1' : 'Task 2'}
Type: ${type}

Question:
${question}

Essay:
${content}`;

  return { system, user };
}
