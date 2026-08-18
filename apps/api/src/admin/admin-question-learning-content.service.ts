import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import {
  GUIDE_SCHEMA_VERSION,
  type AdminCollocationsPatch,
  type AdminCollocationsSurfaceResponse,
  type AdminSampleEssayPatch,
  type AdminSampleEssaySurfaceResponse,
  type AdminSurfaceCascade,
  type AdminWritingGuidePatch,
  type AdminWritingGuideSurfaceResponse,
  type CollocationGroup,
  type SampleEssaySection,
} from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import type {
  WritingParagraph,
  WritingParagraphRole,
} from '../ielts-writing-framework/ielts-writing-structure-validator';
import { validateWritingStructure } from '../ielts-writing-framework/ielts-writing-structure-validator';
import {
  COLLOCATION_PROMPT_VERSION,
  parseCollocationGroups,
  toCurrentCollocationGroups,
} from '../writing-questions/collocation.service';
import { parseGeneratedWritingGuide, validateGeneratedWritingGuide } from '../writing-questions/writing-guide-model-output';
import { normalizeSampleEssaySections } from '../writing-questions/sample-essay-model-output';
import type { SampleEssayFrameworkEntry } from '../writing-questions/sample-essay-types';
import {
  hasMatchingTask1VisualStamp,
  type Task1VisualInventory,
} from '../writing-questions/task1-visual-inventory';

const COLLECTION_NAME = 'writing_questions';
const NOT_FOUND_MESSAGE = 'Writing question not found';

/**
 * writing_questions doc as seen by the learning-content surface — the cache
 * fields the metadata admin service deliberately omits from its own type.
 * Structurally compatible with `SampleSourceIdentityInput` so the essay hash
 * can be computed straight off the doc.
 */
export interface AdminLearningContentQuestion {
  _id: ObjectId;
  task: 'task1' | 'task2';
  type: string;
  prompt: string;
  imageUrl?: string;
  status?: string;
  writingGuide?: { sections: unknown[]; generatedAt: Date; version?: string; visualContentHash?: string };
  collocationSuggestions?: { groups: unknown; generatedAt: Date; version?: string; visualContentHash?: string };
  sampleEssay?: { sections: unknown[]; generatedAt: Date };
  sampleEssayFrameworks?: Record<string, SampleEssayFrameworkEntry>;
  visualInventory?: unknown;
}

/**
 * Read/write the cached learning surfaces (guide, collocations, sample essay)
 * for the admin console. Deliberately AI-free: reads parse what is cached and
 * PATCHes validate + stamp what the admin typed — no OpenAI client, no
 * getOrGenerate* anywhere, so an admin edit can never burn tokens. Parsers are
 * imported as symbols (not injected services) to keep WritingQuestionsModule
 * and its AI providers out of AdminModule.
 */
@Injectable()
export class AdminQuestionLearningContentService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  private get collection() {
    return this.db.collection<AdminLearningContentQuestion>(COLLECTION_NAME);
  }

  // ---------------------------------------------------------------- reads --

  async getWritingGuide(id: string): Promise<AdminWritingGuideSurfaceResponse> {
    const doc = await this.findQuestion(id);
    const cached = doc.writingGuide;
    // An absent or unparseable cache is "generate later", not "empty guide".
    if (!cached) throw new NotFoundException(NOT_FOUND_MESSAGE);
    const parsed = parseGeneratedWritingGuide(doc.task, stringifySections(cached.sections));
    if (!parsed.ok) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return {
      questionId: String(doc._id),
      sections: parsed.sections,
      generatedAt: toIsoString(cached.generatedAt),
      ...(cached.version !== undefined && { version: cached.version }),
      validity: surfaceValidity(doc, cached.version === GUIDE_SCHEMA_VERSION, cached.visualContentHash),
    };
  }

  async getCollocations(id: string): Promise<AdminCollocationsSurfaceResponse> {
    const doc = await this.findQuestion(id);
    const cached = doc.collocationSuggestions;
    if (!cached) throw new NotFoundException(NOT_FOUND_MESSAGE);
    const groups = toCurrentCollocationGroups(cached.groups);
    if (!groups) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return {
      questionId: String(doc._id),
      groups,
      generatedAt: toIsoString(cached.generatedAt),
      validity: surfaceValidity(doc, cached.version === COLLOCATION_PROMPT_VERSION, cached.visualContentHash),
    };
  }

  async getSampleEssay(id: string): Promise<AdminSampleEssaySurfaceResponse> {
    const doc = await this.findQuestion(id);
    const surface = toAdminEssaySurface(doc);
    if (!surface) throw new NotFoundException(NOT_FOUND_MESSAGE);
    if (surface.source === 'legacy') {
      return {
        questionId: String(doc._id),
        sections: surface.sections,
        generatedAt: toIsoString(surface.generatedAt),
        validity: 'legacy',
        source: 'legacy',
      };
    }
    return {
      questionId: String(doc._id),
      sections: surface.sections,
      generatedAt: toIsoString(surface.entry.generatedAt),
      validity: surface.hashMatches ? 'current' : 'stale',
      source: 'framework',
    };
  }

  // --------------------------------------------------------------- writes --

  async updateWritingGuide(
    id: string,
    body: AdminWritingGuidePatch,
  ): Promise<AdminWritingGuideSurfaceResponse> {
    const doc = await this.findQuestion(id);
    const cached = doc.writingGuide;
    if (!cached) throw new NotFoundException(NOT_FOUND_MESSAGE);

    const parsed = validateGeneratedWritingGuide(doc.task, stringifySections(body.sections));
    if (!parsed.ok) {
      throw new BadRequestException({ message: 'Invalid body', issues: parsed.issues });
    }

    // No-op gate: re-parse the stored cache through the SAME parser (it strips
    // legacy body collocations on both sides), then compare canonical JSON.
    // Comparing parsed-vs-parsed — never Mongo raw vs parsed — keeps legacy
    // chips or key ordering from faking a change, because a spurious
    // `generatedAt` restamp flips the essay source hash and forces a paid
    // public regeneration for zero content change.
    const storedParsed = parseGeneratedWritingGuide(doc.task, stringifySections(cached.sections));
    const unchanged =
      storedParsed.ok &&
      JSON.stringify(parsed.sections) === JSON.stringify(storedParsed.sections) &&
      cached.version === GUIDE_SCHEMA_VERSION;
    if (unchanged) {
      return {
        questionId: String(doc._id),
        sections: parsed.sections,
        generatedAt: toIsoString(cached.generatedAt),
        ...(cached.version !== undefined && { version: cached.version }),
        validity: surfaceValidity(doc, true, cached.visualContentHash),
        cascade: computeSampleEssayStaleCascade(doc),
      };
    }

    const now = new Date();
    const updated = await this.collection.findOneAndUpdate(
      { _id: doc._id },
      {
        $set: {
          writingGuide: {
            sections: parsed.sections,
            generatedAt: now,
            version: GUIDE_SCHEMA_VERSION,
            ...(cached.visualContentHash ? { visualContentHash: cached.visualContentHash } : {}),
          },
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return {
      questionId: String(updated._id),
      sections: parsed.sections,
      generatedAt: toIsoString(now),
      version: GUIDE_SCHEMA_VERSION,
      validity: surfaceValidity(updated, true, cached.visualContentHash),
      cascade: computeSampleEssayStaleCascade(updated),
    };
  }

  async updateCollocations(
    id: string,
    body: AdminCollocationsPatch,
  ): Promise<AdminCollocationsSurfaceResponse> {
    const doc = await this.findQuestion(id);
    const cached = doc.collocationSuggestions;
    if (!cached) throw new NotFoundException(NOT_FOUND_MESSAGE);

    const groups = this.parseIncomingGroups(body.groups);

    // Same parsed-vs-parsed no-op gate as the guide (see updateWritingGuide).
    const storedGroups = toCurrentCollocationGroups(cached.groups);
    const unchanged =
      storedGroups !== null &&
      JSON.stringify(groups) === JSON.stringify(storedGroups) &&
      cached.version === COLLOCATION_PROMPT_VERSION;
    if (unchanged) {
      return {
        questionId: String(doc._id),
        groups,
        generatedAt: toIsoString(cached.generatedAt),
        validity: surfaceValidity(doc, true, cached.visualContentHash),
        cascade: computeSampleEssayStaleCascade(doc),
      };
    }

    const now = new Date();
    const updated = await this.collection.findOneAndUpdate(
      { _id: doc._id },
      {
        $set: {
          collocationSuggestions: {
            groups,
            generatedAt: now,
            version: COLLOCATION_PROMPT_VERSION,
            ...(cached.visualContentHash ? { visualContentHash: cached.visualContentHash } : {}),
          },
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return {
      questionId: String(updated._id),
      groups,
      generatedAt: toIsoString(now),
      validity: surfaceValidity(updated, true, cached.visualContentHash),
      cascade: computeSampleEssayStaleCascade(updated),
    };
  }

  async updateSampleEssay(
    id: string,
    body: AdminSampleEssayPatch,
  ): Promise<AdminSampleEssaySurfaceResponse> {
    const doc = await this.findQuestion(id);
    const entry = doc.sampleEssayFrameworks?.[IELTS_WRITING_FRAMEWORK_VERSION];
    // Writes target the current framework entry only: an absent entry (or a
    // legacy-only doc) means "generate later" — a PATCH never seeds one.
    if (!entry) throw new NotFoundException(NOT_FOUND_MESSAGE);

    const sections = this.normalizeIncomingSections(doc.task, body.sections);
    const storedSections = tryNormalizeSections(doc.task, entry.sections);
    const contentChanged =
      storedSections === null || JSON.stringify(sections) !== JSON.stringify(storedSections);
    const currentHash = createSampleSourceHash(doc);

    if (!contentChanged && entry.sourceHash === currentHash) {
      // Full no-op: keep `generatedAt` untouched so identical content never
      // looks regenerated downstream.
      return {
        questionId: String(doc._id),
        sections,
        generatedAt: toIsoString(entry.generatedAt),
        validity: 'current',
        source: 'framework',
      };
    }

    if (!contentChanged) {
      // Re-anchor: the essay text is unchanged but its sources moved (prompt,
      // guide, or collocation edits). Only restamp the hash — sections and
      // generatedAt stay, and the generate-time word floors are skipped since
      // the stored essay already passed them when it was written.
      const reAnchored = await this.collection.findOneAndUpdate(
        { _id: doc._id },
        {
          $set: {
            [`sampleEssayFrameworks.${IELTS_WRITING_FRAMEWORK_VERSION}.sourceHash`]: currentHash,
            updatedAt: new Date(),
          },
        },
        { returnDocument: 'after' },
      );
      if (!reAnchored) throw new NotFoundException(NOT_FOUND_MESSAGE);
      return {
        questionId: String(doc._id),
        sections,
        generatedAt: toIsoString(entry.generatedAt),
        validity: 'current',
        source: 'framework',
      };
    }

    // Real content edit: full generate-time structure validation with the
    // hard word floors (150/250) — admin essays must meet the same bar the
    // grader teaches.
    const paragraphs: WritingParagraph[] = sections.map(({ id, content }) => ({
      role: id as WritingParagraphRole,
      content,
    }));
    const structure = validateWritingStructure({
      task: doc.task,
      paragraphs,
      generationMode: false,
    });
    if (structure.issues.length > 0) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: structure.issues.map(({ code }) => code),
      });
    }

    const now = new Date();
    const updated = await this.collection.findOneAndUpdate(
      { _id: doc._id },
      {
        $set: {
          [`sampleEssayFrameworks.${IELTS_WRITING_FRAMEWORK_VERSION}`]: {
            sourceHash: currentHash,
            sections,
            generatedAt: now,
          },
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return {
      questionId: String(doc._id),
      sections,
      generatedAt: toIsoString(now),
      validity: 'current',
      source: 'framework',
    };
  }

  // ------------------------------------------------------------- helpers --

  private async findQuestion(id: string): Promise<AdminLearningContentQuestion> {
    if (!ObjectId.isValid(id)) throw new NotFoundException(NOT_FOUND_MESSAGE);
    const doc = await this.collection.findOne({ _id: new ObjectId(id) });
    // Any status — archived questions stay readable/editable by admins; only
    // the public endpoints filter to published.
    if (!doc) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return doc;
  }

  private parseIncomingGroups(groups: CollocationGroup[]): CollocationGroup[] {
    try {
      return parseCollocationGroups(groups);
    } catch (error) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: [error instanceof Error ? error.message : 'invalid_groups'],
      });
    }
  }

  private normalizeIncomingSections(task: string, sections: SampleEssaySection[]) {
    try {
      return normalizeSampleEssaySections(task, sections);
    } catch (error) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: [error instanceof Error ? error.message : 'invalid_sections'],
      });
    }
  }
}

function surfaceValidity(
  doc: AdminLearningContentQuestion,
  versionCurrent: boolean,
  surfaceHash?: string,
): 'current' | 'stale' {
  if (!versionCurrent) return 'stale'
  if (doc.task !== 'task1') return 'current'
  return hasMatchingTask1VisualStamp({
    task: doc.task,
    imageUrl: doc.imageUrl,
    visualInventory: doc.visualInventory as Task1VisualInventory | undefined,
  }, surfaceHash) ? 'current' : 'stale'
}

/**
 * Essay surface for admin reads. Unlike the public serving paths, a stale hash
 * is NOT a miss: the admin console edits cached content, so a parseable entry
 * with a drifted hash surfaces as `validity: 'stale'` instead of 404/redirect
 * to generation.
 */
export type AdminEssaySurface =
  | {
      source: 'framework';
      entry: SampleEssayFrameworkEntry;
      sections: SampleEssaySection[];
      hashMatches: boolean;
    }
  | { source: 'legacy'; sections: SampleEssaySection[]; generatedAt: Date };

/**
 * Framework-first essay resolution: the current-version framework entry wins
 * when it normalizes (hash match only decides `validity`, not visibility);
 * otherwise a normalizable legacy essay is served as `legacy`; anything else
 * is unparseable → the caller 404s.
 */
export function toAdminEssaySurface(
  doc: AdminLearningContentQuestion,
): AdminEssaySurface | null {
  const entry = doc.sampleEssayFrameworks?.[IELTS_WRITING_FRAMEWORK_VERSION];
  if (entry) {
    const sections = tryNormalizeSections(doc.task, entry.sections);
    if (sections) {
      return {
        source: 'framework',
        entry,
        sections,
        hashMatches: entry.sourceHash === createSampleSourceHash(doc),
      };
    }
  }
  if (doc.sampleEssay) {
    const sections = tryNormalizeSections(doc.task, doc.sampleEssay.sections);
    if (sections) {
      return { source: 'legacy', sections, generatedAt: doc.sampleEssay.generatedAt };
    }
  }
  return null;
}

/**
 * Post-edit side-effect flags for the admin UI. The essay anchor hashes the
 * question sources AND the full guide/collocation caches, so any of those
 * edits can flip it. `sampleEssayStale` is true only when there is a
 * parseable essay that no longer matches its anchor (a framework entry whose
 * hash still matches is fresh; a legacy-only doc can never match). Public
 * reads lazy-regenerate stale essays only for published questions.
 */
export function computeSampleEssayStaleCascade(
  doc: AdminLearningContentQuestion,
): AdminSurfaceCascade {
  const entry = doc.sampleEssayFrameworks?.[IELTS_WRITING_FRAMEWORK_VERSION];
  if (entry && tryNormalizeSections(doc.task, entry.sections) !== null) {
    const stale = entry.sourceHash !== createSampleSourceHash(doc);
    return {
      sampleEssayStale: stale,
      publicWillLazyRegenerate: stale && doc.status === 'published',
    };
  }
  if (doc.sampleEssay && tryNormalizeSections(doc.task, doc.sampleEssay.sections) !== null) {
    return {
      sampleEssayStale: true,
      publicWillLazyRegenerate: doc.status === 'published',
    };
  }
  return { sampleEssayStale: false, publicWillLazyRegenerate: false };
}

function tryNormalizeSections(task: string, sections: unknown): SampleEssaySection[] | null {
  try {
    return normalizeSampleEssaySections(task, sections as unknown[]);
  } catch {
    return null;
  }
}

function stringifySections(sections: unknown): string {
  return JSON.stringify({ sections });
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
