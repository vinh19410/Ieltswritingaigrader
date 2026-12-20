export type QuestionTask = 'task1' | 'task2';
export type QuestionStatus = 'draft' | 'published' | 'archived';
export type SurfaceType = 'writing_guide' | 'collocations' | 'sample_essay';

export interface D1WritingQuestionRow {
  id: string;
  contentHash: string;
  task: QuestionTask;
  type: string;
  status: QuestionStatus;
  title: string;
  promptText: string;
  sourceUrl: string | null;
  sourceImageUrl: string | null;
  tagsJson: string;
  visualInventoryJson: string | null;
  metaJson: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface D1QuestionSurfaceRow {
  questionId: string;
  surfaceType: SurfaceType;
  version: string;
  sourceHash: string;
  generatedAt: string;
  payloadJson: string;
}

export interface D1QuestionRawPayloadRow {
  questionId: string;
  rawPayloadJson: string | null;
  rawPayloadR2Key: string | null;
  updatedAt: string;
}

export interface D1ThrottleConfigRow {
  plan: string;
  dailySoftCap: number;
  enabled: 0 | 1;
  updatedAt: string;
}

export interface QuestionsEtlDataset {
  throttleConfigs: D1ThrottleConfigRow[];
  questions: D1WritingQuestionRow[];
  surfaces: D1QuestionSurfaceRow[];
  rawPayloads: D1QuestionRawPayloadRow[];
}

export interface MongoQuestionDoc {
  _id?: unknown;
  id?: unknown;
  contentHash?: unknown;
  task?: unknown;
  type?: unknown;
  status?: unknown;
  title?: unknown;
  prompt?: unknown;
  sourceUrl?: unknown;
  sourceImageUrl?: unknown;
  imageUrl?: unknown;
  tags?: unknown;
  visualInventory?: unknown;
  difficulty?: unknown;
  sampleAnswer?: unknown;
  sourceName?: unknown;
  importedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  writingGuide?: unknown;
  collocationSuggestions?: unknown;
  sampleEssay?: unknown;
  sampleEssayFrameworks?: unknown;
  rawPayload?: unknown;
  [key: string]: unknown;
}

export interface PreflightViolation {
  table: string;
  id: string;
  byteSize: number;
  limit: number;
  reason: string;
}

export interface PreflightOffload {
  questionId: string;
  r2Key: string;
  filePath: string;
  byteSize: number;
}

export interface PreflightReport {
  ok: boolean;
  checkedRows: number;
  maxRowBytes: number;
  violations: PreflightViolation[];
  offloads: PreflightOffload[];
}

export interface ReconcileCountResult {
  expected: number;
  actual: number;
  match: boolean;
}

export interface ReconcileBucketMismatch {
  table: string;
  bucketIndex: number;
  expectedHash: string;
  actualHash: string;
  firstMismatchId: string;
}

export interface ReconcileReport {
  ok: boolean;
  mismatchCount: number;
  tier1: {
    counts: Record<string, ReconcileCountResult>;
    premiumSeedPresent: boolean;
  };
  tier2: {
    mismatches: string[];
    expected: Record<string, number>;
    actual: Record<string, number>;
  };
  tier3: {
    bucketSize: number;
    checkedTables: string[];
    mismatches: ReconcileBucketMismatch[];
  };
}
