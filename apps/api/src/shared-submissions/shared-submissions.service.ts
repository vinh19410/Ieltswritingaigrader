import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
  Inject,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClerkClient } from '@clerk/backend';
import { Db, ObjectId } from 'mongodb';
import {
  buildShareUrlPath,
  createShareToken,
  sharedSubmissionSchema,
  type CreateShareComment,
  type ShareComment,
  type ShareCommentList,
  type SharedSubmission,
  type SubmissionShareState,
  type UpdateShareComment,
} from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';
import { getReplayableRewriteCache } from '../submissions/submission-rewrite-cache';

const SHARES = 'submission_shares';
const COMMENTS = 'share_comments';
const ESSAYS = 'essays';
const GRADING = 'grading_results';

type ShareDoc = {
  _id: ObjectId;
  shareToken: string;
  submissionId: ObjectId;
  ownerUserId: string;
  status: 'active' | 'disabled';
  createdAt: Date;
  updatedAt: Date;
};

type CommentDoc = {
  _id: ObjectId;
  shareId: ObjectId;
  commenterUserId: string;
  content: string;
  identityMode: 'public' | 'anonymous';
  displayName?: string;
  avatarUrl?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class SharedSubmissionsService {
  private readonly logger = new Logger(SharedSubmissionsService.name);
  private readonly clerkClient: ReturnType<typeof createClerkClient>;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
  ) {
    this.clerkClient = createClerkClient({
      secretKey: this.configService.getOrThrow<string>('CLERK_SECRET_KEY'),
    });
  }

  async getOwnerShareState(userId: string, submissionId: string): Promise<SubmissionShareState> {
    await this.requireOwnedEssay(userId, submissionId);
    const share = await this.findShareBySubmission(submissionId);
    return this.toOwnerState(share);
  }

  async setOwnerShareEnabled(
    userId: string,
    submissionId: string,
    enabled: boolean,
  ): Promise<SubmissionShareState> {
    const essayId = await this.requireOwnedEssay(userId, submissionId);
    const now = new Date();
    const existing = await this.findShareBySubmission(submissionId);

    if (!enabled) {
      if (!existing) {
        return { enabled: false };
      }
      if (existing.status === 'disabled') {
        return this.toOwnerState(existing);
      }
      const updated = await this.db.collection(SHARES).findOneAndUpdate(
        { _id: existing._id, status: 'active' },
        { $set: { status: 'disabled', updatedAt: now } },
        { returnDocument: 'after' },
      );
      return this.toOwnerState((updated as ShareDoc | null) ?? { ...existing, status: 'disabled', updatedAt: now });
    }

    // enable
    if (!existing) {
      const shareToken = createShareToken();
      const doc: ShareDoc = {
        _id: new ObjectId(),
        shareToken,
        submissionId: essayId,
        ownerUserId: userId,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      try {
        await this.db.collection(SHARES).insertOne(doc);
        return this.toOwnerState(doc);
      } catch (err) {
        if (isDuplicateKey(err)) {
          const raced = await this.findShareBySubmission(submissionId);
          if (raced) return this.toOwnerState(raced);
        }
        throw err;
      }
    }

    if (existing.status === 'active') {
      return this.toOwnerState(existing);
    }

    // disabled → active: rotate token atomically
    const shareToken = createShareToken();
    const updated = await this.db.collection(SHARES).findOneAndUpdate(
      { _id: existing._id, status: 'disabled' },
      { $set: { status: 'active', shareToken, updatedAt: now } },
      { returnDocument: 'after' },
    );
    if (!updated) {
      const current = await this.findShareBySubmission(submissionId);
      return this.toOwnerState(current);
    }
    return this.toOwnerState(updated as ShareDoc);
  }

  async getSharedSubmission(shareToken: string, viewerUserId: string): Promise<SharedSubmission> {
    const share = await this.requireActiveShare(shareToken);
    const essay = await this.db.collection(ESSAYS).findOne({ _id: share.submissionId });
    if (!essay) {
      throw new NotFoundException('Shared submission not found');
    }
    const grading = await this.db.collection(GRADING).findOne({ essayId: share.submissionId });
    const payload = {
      shareToken: share.shareToken,
      canComment: share.ownerUserId !== viewerUserId,
      essay: {
        content: String(essay.content ?? ''),
        question: String(essay.question ?? ''),
        task: essay.task,
        type: essay.type,
        ...(essay.questionId ? { questionId: String(essay.questionId) } : {}),
      },
      wordCount: Number(essay.wordCount ?? 0),
      submittedAt: essay.submittedAt instanceof Date
        ? essay.submittedAt.toISOString()
        : String(essay.submittedAt ?? new Date(0).toISOString()),
      gradingResult: mapSharedGrading(grading),
    };
    // Runtime contract guard: reject accidental internal-field leaks.
    return sharedSubmissionSchema.parse(payload);
  }

  async listComments(
    shareToken: string,
    viewerUserId: string,
    page: number,
    limit: number,
  ): Promise<ShareCommentList> {
    const share = await this.requireActiveShare(shareToken);
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 20);
    const skip = (safePage - 1) * safeLimit;
    const filter = { shareId: share._id };

    const [items, total] = await Promise.all([
      this.db
        .collection(COMMENTS)
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .toArray() as Promise<CommentDoc[]>,
      this.db.collection(COMMENTS).countDocuments(filter),
    ]);

    return {
      items: items.map((doc) => this.toCommentDto(doc, viewerUserId)),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 0,
    };
  }

  async createComment(
    shareToken: string,
    userId: string,
    input: CreateShareComment,
  ): Promise<ShareComment> {
    const share = await this.requireActiveShare(shareToken);
    if (share.ownerUserId === userId) {
      throw new ForbiddenException('Submission owners cannot comment on their own shared submission');
    }
    const now = new Date();
    const content = input.content.trim();
    const doc: CommentDoc = {
      _id: new ObjectId(),
      shareId: share._id,
      commenterUserId: userId,
      content,
      identityMode: input.identityMode,
      createdAt: now,
      updatedAt: now,
    };

    if (input.identityMode === 'public') {
      const identity = await this.resolvePublicIdentity(userId);
      doc.displayName = identity.displayName;
      doc.avatarUrl = identity.avatarUrl;
    }

    await this.db.collection(COMMENTS).insertOne(doc);
    return this.toCommentDto(doc, userId);
  }

  async updateComment(
    shareToken: string,
    userId: string,
    commentId: string,
    input: UpdateShareComment,
  ): Promise<ShareComment> {
    const share = await this.requireActiveShare(shareToken);
    const comment = await this.requireComment(share._id, commentId);
    if (comment.commenterUserId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    const content = input.content.trim();
    const now = new Date();
    const updated = await this.db.collection(COMMENTS).findOneAndUpdate(
      { _id: comment._id, commenterUserId: userId },
      { $set: { content, updatedAt: now } },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    return this.toCommentDto(updated as CommentDoc, userId);
  }

  async deleteComment(shareToken: string, userId: string, commentId: string): Promise<void> {
    const share = await this.requireActiveShare(shareToken);
    const comment = await this.requireComment(share._id, commentId);
    if (comment.commenterUserId !== userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }
    const result = await this.db.collection(COMMENTS).deleteOne({
      _id: comment._id,
      commenterUserId: userId,
    });
    if (result.deletedCount === 0) {
      throw new ForbiddenException('You can only delete your own comments');
    }
  }

  private async requireOwnedEssay(userId: string, submissionId: string): Promise<ObjectId> {
    if (!ObjectId.isValid(submissionId)) {
      throw new NotFoundException('Submission not found');
    }
    const essayId = new ObjectId(submissionId);
    const essay = await this.db.collection(ESSAYS).findOne({ _id: essayId, userId });
    if (!essay) {
      throw new NotFoundException('Submission not found');
    }
    return essayId;
  }

  private async findShareBySubmission(submissionId: string): Promise<ShareDoc | null> {
    if (!ObjectId.isValid(submissionId)) return null;
    return (await this.db.collection(SHARES).findOne({
      submissionId: new ObjectId(submissionId),
    })) as ShareDoc | null;
  }

  private async requireActiveShare(shareToken: string): Promise<ShareDoc> {
    const share = (await this.db.collection(SHARES).findOne({
      shareToken,
      status: 'active',
    })) as ShareDoc | null;
    if (!share) {
      throw new NotFoundException('Shared submission not found');
    }
    return share;
  }

  private async requireComment(shareId: ObjectId, commentId: string): Promise<CommentDoc> {
    if (!ObjectId.isValid(commentId)) {
      throw new NotFoundException('Comment not found');
    }
    const comment = (await this.db.collection(COMMENTS).findOne({
      _id: new ObjectId(commentId),
      shareId,
    })) as CommentDoc | null;
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    return comment;
  }

  private toOwnerState(share: ShareDoc | null): SubmissionShareState {
    if (!share || share.status !== 'active') {
      return {
        enabled: false,
        ...(share?.updatedAt ? { updatedAt: share.updatedAt.toISOString() } : {}),
      };
    }
    return {
      enabled: true,
      shareToken: share.shareToken,
      shareUrlPath: buildShareUrlPath(share.shareToken),
      updatedAt: share.updatedAt.toISOString(),
    };
  }

  private toCommentDto(doc: CommentDoc, viewerUserId: string): ShareComment {
    const base: ShareComment = {
      id: doc._id.toHexString(),
      content: doc.content,
      identityMode: doc.identityMode,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      isMine: doc.commenterUserId === viewerUserId,
    };
    if (doc.identityMode === 'public') {
      return {
        ...base,
        displayName: doc.displayName ?? 'Learner',
        avatarUrl: doc.avatarUrl ?? null,
      };
    }
    return base;
  }

  private async resolvePublicIdentity(userId: string): Promise<{
    displayName: string;
    avatarUrl: string | null;
  }> {
    try {
      const user = await this.clerkClient.users.getUser(userId);
      const displayName =
        [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
        user.username ||
        'Learner';
      const avatarUrl = typeof user.imageUrl === 'string' && user.imageUrl.startsWith('https://')
        ? user.imageUrl
        : null;
      return { displayName, avatarUrl };
    } catch (err) {
      this.logger.warn(`Failed to resolve public identity for ${userId}`, err);
      throw new BadGatewayException('Unable to resolve public identity. Please try again.');
    }
  }
}

function mapSharedGrading(grading: Record<string, unknown> | null): SharedSubmission['gradingResult'] {
  if (!grading) return null;
  const rewriteCache = getReplayableRewriteCache(grading);

  return {
    overallBand: grading.overallBand as number,
    taskResponse: grading.taskResponse as never,
    coherenceCohesion: grading.coherenceCohesion as never,
    lexicalResource: grading.lexicalResource as never,
    grammaticalRange: grading.grammaticalRange as never,
    errors: (grading.errors as never) ?? [],
    ...(typeof grading.wordCount === 'number' ? { wordCount: grading.wordCount } : {}),
    ...(grading.wordCountWarning ? { wordCountWarning: grading.wordCountWarning as never } : {}),
    ...(grading.strengthsSummary ? { strengthsSummary: grading.strengthsSummary as never } : {}),
    ...(grading.paragraphFeedback ? { paragraphFeedback: grading.paragraphFeedback as never } : {}),
    ...(grading.logicAnalysis ? { logicAnalysis: grading.logicAnalysis as never } : {}),
    ...(grading.sentenceCorrections ? { sentenceCorrections: grading.sentenceCorrections as never } : {}),
    ...(grading.vocabularyEnhancements
      ? { vocabularyEnhancements: grading.vocabularyEnhancements as never }
      : {}),
    ...(rewriteCache && {
      fullEssayRewrite: rewriteCache.fullEssayRewrite,
      improvedEssayCollocations: rewriteCache.improvedEssayCollocations,
      ...(rewriteCache.upgradedBands && {
        upgradedBands: rewriteCache.upgradedBands,
        upgradedOverallBand: rewriteCache.upgradedOverallBand,
        wordCount: rewriteCache.wordCount,
      }),
    }),
  };
}

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000);
}
