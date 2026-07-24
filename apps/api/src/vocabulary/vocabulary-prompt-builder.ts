import type { VocabularyDirection } from '@writebuddy/contracts';

export function buildVocabularyPrompt(
  word: string,
  direction: VocabularyDirection,
): { system: string; user: string } {
  const isEnVi = direction === 'en-vi';

  const system = `You are an IELTS vocabulary expert. Your task is to provide comprehensive vocabulary information for IELTS writing learners.

Output ONLY valid JSON matching this exact schema:
{
  "word": "<the input word in its base/dictionary form>",
  "direction": "${direction}",
  "definition": "<${isEnVi ? 'Vietnamese definition' : 'English definition with Vietnamese explanation'}>",
  "phonetic": "/fəˈnet.ɪk/",
  "partOfSpeech": "<noun/verb/adjective/adverb/etc>",
  "examples": ["<3 example sentences used in IELTS writing context>"],
  "collocations": ["<5-7 common collocations for IELTS writing>"],
  "bandLevel": "<one of: B5-6, B6-7, B7-8, B8-9>",
  "writingTips": "<practical tips for using this word in IELTS essays, in Vietnamese>",
  "commonMistakes": "<common errors Vietnamese learners make with this word, in Vietnamese>",
  "synonyms": ["<4-6 synonyms appropriate for IELTS writing>"]
}

Band level guide:
- B5-6: Basic vocabulary, commonly used, easy to replace
- B6-7: Intermediate, shows some range
- B7-8: Advanced, shows good lexical resource
- B8-9: Sophisticated, shows exceptional vocabulary control

Rules:
- All definitions, writingTips, and commonMistakes in Vietnamese
- Examples must be full sentences suitable for IELTS Task 2 or Task 1 writing
- Collocations should be 2-3 word phrases commonly used in academic writing
- phonetic pronunciation must be enclosed by exactly one slash pair and use phonetic symbols, like /fəˈnet.ɪk/
- Use schwa ə, stress marks ˈ ˌ, length ː, and phonetic consonants/vowels (ʃ tʃ ð θ ŋ ɪ æ ɒ ɔ ʊ etc.) as needed
- NEVER use English respelling or dictionary guides such as /thuh/, /kuhm-PEHRZ/, /prih-FUR/, /WAH-ching/, or hyphenated ALL-CAPS stress spellings
- Prefer British phonetic pronunciation when UK/US variants differ (IELTS context)
- Synonyms should vary in band level to show progression
- Return ONLY the JSON object, no other text`;

  const user = isEnVi
    ? `Look up the English word: "${word}"\nProvide Vietnamese definition and IELTS writing context.`
    : `Look up the Vietnamese word: "${word}"\nProvide English equivalents and IELTS writing context.`;

  return { system, user };
}
