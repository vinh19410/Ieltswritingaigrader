import type { SampleEssaySection } from '@writebuddy/contracts';
import type { ObjectId } from 'mongodb';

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
}

export interface SampleEssayFrameworkConfigDoc {
  _id: 'active';
  activeVersion?: string;
  previousVersion?: string;
  updatedAt?: Date;
}
