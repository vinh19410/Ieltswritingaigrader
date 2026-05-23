export function generateMockGrading(essay: {
  task: string;
  type: string;
  content: string;
  question: string;
}) {
  const wordCount = essay.content.split(/\s+/).filter((w) => w.length > 0).length;

  const baseScore = wordCount < 150 ? 5.0 : wordCount < 200 ? 5.5 : wordCount < 250 ? 6.0 : 6.5;
  const variance = () => Math.random() * 1.0 - 0.5;

  const taskResponse = {
    band: Math.max(4.0, Math.min(9.0, baseScore + variance())),
    description:
      essay.task === "task1"
        ? "Your report demonstrates adequate coverage of the key features, though some details could be more fully developed."
        : "Your essay addresses the question with a clear position, but some arguments need more development and specific examples.",
    strengths:
      essay.task === "task1"
        ? [
            "Clear overview statement identifying main trends",
            "Appropriate use of data to support descriptions",
            "Logical organization of information",
          ]
        : [
            "Clear thesis statement in introduction",
            "Relevant arguments supporting your position",
            "Appropriate conclusion summarizing main points",
          ],
    weaknesses:
      essay.task === "task1"
        ? [
            "Some significant features not highlighted",
            "Overview could be more comprehensive",
            "Minor data inaccuracies in reporting figures",
          ]
        : [
            "Some arguments are under-developed",
            "Limited use of specific examples",
            "Counterarguments could be explored more thoroughly",
          ],
    suggestions:
      essay.task === "task1"
        ? [
            "Include a clearer overview identifying 2-3 key trends",
            "Focus on comparing/contrasting data rather than listing",
            "Avoid unnecessary detail for minor features",
          ]
        : [
            "Develop each body paragraph with specific, real-world examples",
            "Ensure each argument directly answers the question",
            "Address counterarguments to show critical thinking",
          ],
  };

  const coherenceCohesion = {
    band: Math.max(4.0, Math.min(9.0, baseScore + 0.5 + variance())),
    description:
      "Your essay shows good organization with clear paragraphing, though some cohesive devices are overused or mechanical.",
    strengths: [
      "Clear paragraph structure with topic sentences",
      "Logical progression of ideas within paragraphs",
      "Effective use of reference words (this, these, etc.)",
    ],
    weaknesses: [
      "Overuse of common linking words (moreover, furthermore)",
      "Some paragraphs lack internal cohesion",
      "Occasional unclear pronoun references",
    ],
    suggestions: [
      "Vary cohesive devices - use synonyms, paraphrasing",
      "Use more sophisticated linkers (consequently, notwithstanding)",
      "Ensure each paragraph has one clear central idea",
    ],
  };

  const lexicalResource = {
    band: Math.max(4.0, Math.min(9.0, baseScore - 0.3 + variance())),
    description:
      "You demonstrate adequate vocabulary range for the task, with some attempts at less common items, though there are noticeable errors in word choice and collocation.",
    strengths: [
      "Good attempt at topic-specific vocabulary",
      "Some use of less common lexical items",
      "Generally effective paraphrasing of the question",
    ],
    weaknesses: [
      "Noticeable errors in word choice and collocation",
      "Some repetition of basic vocabulary",
      "Occasional awkward phrasing affecting clarity",
    ],
    suggestions: [
      "Learn collocations as chunks (e.g., 'take measures', not 'make measures')",
      "Use a collocation dictionary to check word partnerships",
      "Practice paraphrasing with synonyms and different word forms",
    ],
  };

  const grammaticalRange = {
    band: Math.max(4.0, Math.min(9.0, baseScore - 0.5 + variance())),
    description:
      "You use a mix of simple and complex sentence structures with reasonable accuracy, though errors in complex structures are noticeable.",
    strengths: [
      "Variety of sentence structures used",
      "Mostly accurate use of basic tenses",
      "Attempts at complex sentences with subordinate clauses",
    ],
    weaknesses: [
      "Frequent errors in subject-verb agreement",
      "Problems with article usage (a/an/the)",
      "Comma splices and run-on sentences present",
    ],
    suggestions: [
      "Review subject-verb agreement rules, especially with complex subjects",
      "Practice article usage with countable/uncountable nouns",
      "Use semicolons or conjunctions to join independent clauses",
    ],
  };

  const overallBand =
    (taskResponse.band +
      coherenceCohesion.band +
      lexicalResource.band +
      grammaticalRange.band) /
    4;

  const errors = [
    {
      category: "Subject-Verb Agreement",
      count: Math.floor(Math.random() * 4) + 2,
      examples: [
        {
          text: "The number of students are increasing",
          correction: "The number of students is increasing",
          explanation: "'Number' is singular, so we use 'is', not 'are'",
        },
        {
          text: "Each of the countries have their own policy",
          correction: "Each of the countries has its own policy",
          explanation: "'Each' is singular and requires 'has'",
        },
      ],
    },
    {
      category: "Article Usage (a/an/the)",
      count: Math.floor(Math.random() * 5) + 3,
      examples: [
        {
          text: "Education is important factor",
          correction: "Education is an important factor",
          explanation: "Countable singular nouns need an article",
        },
        {
          text: "The technology has changed our lives",
          correction: "Technology has changed our lives",
          explanation: "General concepts don't need 'the'",
        },
      ],
    },
    {
      category: "Comma Splices",
      count: Math.floor(Math.random() * 3) + 2,
      examples: [
        {
          text: "Technology is advancing, people rely on it more",
          correction: "Technology is advancing, so people rely on it more",
          explanation: "Two independent clauses need a conjunction or semicolon",
        },
      ],
    },
    {
      category: "Word Choice/Collocation",
      count: Math.floor(Math.random() * 4) + 2,
      examples: [
        {
          text: "make a decision",
          correction: "take measures / make a decision",
          explanation: "We 'take measures' but 'make decisions'",
        },
      ],
    },
  ];

  return {
    overallBand: Math.round(overallBand * 2) / 2,
    taskResponse,
    coherenceCohesion,
    lexicalResource,
    grammaticalRange,
    essay,
    errors,
  };
}
