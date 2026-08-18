import type { SampleEssaySection } from '@writebuddy/contracts';
import type { ObjectId } from 'mongodb';
import type { Task1VisualInventory } from './task1-visual-inventory';

export interface SampleEssayFrameworkEntry {
  sourceHash: string;
  sections: SampleEssaySection[];
  generatedAt: Date;
}

export interface WritingQuestionSampleDoc {
  _id: ObjectId;
  task: 'task1' | 'task2';
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  status?: string;
  sampleEssay?: {
    sections: SampleEssaySection[];
    generatedAt: Date;
  };
  sampleEssayFrameworks?: Record<string, SampleEssayFrameworkEntry>;
  /** Teacher guide cache the sample essay anchors its ideas to. */
  writingGuide?: {
    sections: unknown[];
    generatedAt: Date;
    version?: string;
    visualContentHash?: string;
  };
  /** Collocation cache the sample essay must draw vocabulary from. */
  collocationSuggestions?: {
    groups: unknown;
    generatedAt: Date;
    /** Prompt version gate; a mismatch triggers lazy collocation regeneration. */
    version?: string;
    visualContentHash?: string;
  };
  visualInventory?: Task1VisualInventory;
}
