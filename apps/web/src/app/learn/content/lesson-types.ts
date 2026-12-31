import type { LearnLessonId } from "@writebuddy/contracts";
import type { SentenceMarkKind } from "../sentence-marks";

/** A part of a text, copied exactly, with what Mèo Cam says about it. */
export interface QuotedNote {
  quote: string;
  note: string;
}

export interface ChoiceQuestion {
  itemId: string;
  /** In a gap question `___` marks the place the chosen option goes to. */
  text: string;
  /** The sentence `text` was made from, when the two have to be compared. */
  source?: string;
  options: readonly string[];
  answer: number;
  why: string;
  /** The faulty `text`, corrected. */
  fix?: string;
  /** Feedback for one wrong option, by its place in `options`. */
  wrong?: Readonly<Record<number, string>>;
}

/** Task Response, Coherence, Lexical, Grammar. */
export type FourBands = readonly [number, number, number, number];

export type MascotPose = "cheer" | "point" | "proud" | "shock" | "strict" | "think";

interface StepText {
  heading: string;
  lead: string;
}

export interface BetStep extends StepText {
  kind: "bet";
  itemId: string;
  sentence: string;
  band: number;
  notes: readonly QuotedNote[];
}

export interface ChoicesStep extends StepText {
  kind: "choices";
  look: "cards" | "sheet" | "gap";
  /** What Mèo Cam says before an answer. */
  tip: string;
  bands?: FourBands;
  questions: readonly ChoiceQuestion[];
}

export interface ColumnsStep extends StepText {
  kind: "columns";
  /** The lexical column is the one the learner moves. */
  bands: FourBands;
  targetBand: number;
  easierBands: FourBands;
}

export interface DuelText {
  band: number;
  text: string;
  notes: readonly QuotedNote[];
}

export interface DuelStep extends StepText {
  kind: "duel";
  itemId: string;
  reasonsItemId: string;
  better: DuelText;
  worse: DuelText;
  reasons: readonly { text: string; isTrue: boolean }[];
  conclusion: string;
}

export interface RedPenSentence {
  text: string;
  /** Set on the sentences that have to be struck out. */
  fault?: { itemId: string; why: string };
}

export interface RedPenStep extends StepText {
  kind: "redPen";
  /** What is asked when a missed sentence comes back in a later lesson, next to two that were fine. */
  reviewText: string;
  /** How many sentences may be struck out before the pen runs dry. */
  strokes: number;
  secondsLimit?: number;
  sentences: readonly RedPenSentence[];
}

export interface FormulaStep extends StepText {
  kind: "formula";
  /** The plain sentence the model grew from. */
  before?: string;
  model: string;
  parts: readonly QuotedNote[];
  formula: string;
}

export interface OrderQuestion {
  itemId: string;
  source: string;
  /** The right order. */
  answer: readonly string[];
  /** Pieces that belong nowhere. */
  decoys: readonly string[];
  why: string;
}

export interface OrderStep extends StepText {
  kind: "order";
  questions: readonly OrderQuestion[];
}

export interface ReviewStep {
  kind: "review";
  /** Asked when the learner has nothing to repair. */
  fallbackItemIds: readonly string[];
}

export interface SentenceStep extends StepText {
  kind: "sentence";
  /** The habit this lesson removes, or null when the sentence is written for the first time. */
  focus: SentenceMarkKind | null;
  hint: string;
}

export interface SelfCheckStep extends StepText {
  kind: "selfCheck";
  passes: readonly { mark: SentenceMarkKind; title: string; how: string }[];
}

export interface FinishStep {
  kind: "finish";
  cheatSheet: readonly string[];
  teaser: string;
}

export type LessonStep =
  | BetStep
  | ChoicesStep
  | ColumnsStep
  | DuelStep
  | RedPenStep
  | FormulaStep
  | OrderStep
  | ReviewStep
  | SentenceStep
  | SelfCheckStep
  | FinishStep;

export interface LessonContent {
  id: LearnLessonId;
  steps: readonly LessonStep[];
}
