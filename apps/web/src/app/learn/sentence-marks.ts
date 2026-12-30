/**
 * Finds the five habits Module 1 works on, with plain rules and no AI, so that a sentence can be
 * marked while the learner looks at it. The rules guess: nothing may block a learner because of them.
 */
export type SentenceMarkKind = "splice" | "nominal" | "colloc" | "hedge" | "extend";

export interface SentenceMark {
  start: number;
  end: number;
  kind: SentenceMarkKind;
}

const VERB =
  /\b(is|are|was|were|has|have|had|do|does|did|can|could|will|would|should|may|might|must|cannot|makes?|causes?|leads?|needs?|helps?|gives?|gets?|goes|go|uses?|think|believe|becomes?|tends?|drives?|wants?|pollutes?|damages?|harms?|creates?|increases?|affects?)\b/i;
const OPENS_DEPENDENT_CLAUSE =
  /^(although|though|because|if|when|while|since|as|after|before|unless|until|whereas|even|despite)\b/i;
const CONTINUES_SENTENCE =
  /^(because|which|who|whom|whose|where|when|while|whereas|although|though|if|since|as|especially|such|including|\w+ing)\b/i;
const COORDINATOR = /^(and|but|so|or|yet|nor)\b/i;
const CAUTIOUS =
  /\b(tends? to|may|might|could|can|likely|arguably|often|generally|usually|appears? to|seems? to|would)\b/i;
const VAGUE = /\b(?:(?:very|really|so) )?(?:good|bad|big|nice)\b|\bvery \w+|\ba lot of\b|\bthings?\b/gi;
const ABSOLUTE = /\b(always|never|everybody|everyone|definitely|proves?)\b/i;
const PLAIN_CLAIM =
  /\b(is|are|makes?|causes?|leads? to|will|pollutes?|damages?|harms?|creates?|increases?|affects?|exacerbates?)\b/gi;
const WORDY_SUBJECT = /^\s*((?:many|some|most|a lot of)?\s*(?:people|students|we|they)\s+\w+)/i;

/** Offsets of the commas that join two complete sentences. */
export function findCommaSplices(sentence: string): number[] {
  const splices: number[] = [];
  let hasMainClause = false;
  let offset = 0;
  sentence.split(",").forEach((part, index) => {
    const clause = part.trim();
    const hasVerb = VERB.test(clause);
    if (index === 0) {
      hasMainClause = hasVerb && !OPENS_DEPENDENT_CLAUSE.test(clause);
    } else if (COORDINATOR.test(clause)) {
      hasMainClause ||= hasVerb;
    } else if (!CONTINUES_SENTENCE.test(clause) && hasVerb) {
      if (hasMainClause) splices.push(offset - 1);
      hasMainClause = true;
    }
    offset += part.length + 1;
  });
  return splices;
}

/**
 * Marks in reading order, never overlapping. `isSingleSentence` turns on the rules that only make
 * sense for the learner's one sentence, where a plain subject or a missing consequence stands out.
 */
export function findSentenceMarks(text: string, { isSingleSentence }: { isSingleSentence: boolean }): SentenceMark[] {
  const marks: SentenceMark[] = [];
  const add = (start: number, end: number, kind: SentenceMarkKind) => {
    if (!marks.some((mark) => start < mark.end && end > mark.start)) marks.push({ start, end, kind });
  };

  for (const { 0: sentence, index: start } of text.matchAll(/[^.!?\n]+[.!?]*/g)) {
    if (!sentence.trim()) continue;
    for (const comma of findCommaSplices(sentence)) add(start + comma, start + comma + 1, "splice");
    for (const { 0: words, index } of sentence.matchAll(VAGUE)) {
      add(start + index, start + index + words.length, "colloc");
    }

    const claim = ABSOLUTE.exec(sentence)
      ?? (isSingleSentence && !CAUTIOUS.test(sentence) ? [...sentence.matchAll(PLAIN_CLAIM)].at(-1) : undefined);
    if (claim) add(start + claim.index, start + claim.index + claim[0].length, "hedge");

    const subject = isSingleSentence ? WORDY_SUBJECT.exec(sentence)?.[1] : undefined;
    if (subject) {
      const subjectStart = start + sentence.indexOf(subject);
      add(subjectStart, subjectStart + subject.length, "nominal");
    }
  }

  if (isSingleSentence && !/,\s*\w+ing\b/i.test(text)) {
    const end = text.trimEnd().length;
    if (end > 0) add(end - 1, end, "extend");
  }
  return marks.sort((a, b) => a.start - b.start);
}

export function getMarkKinds(sentence: string): SentenceMarkKind[] {
  return [...new Set(findSentenceMarks(sentence, { isSingleSentence: true }).map((mark) => mark.kind))];
}
