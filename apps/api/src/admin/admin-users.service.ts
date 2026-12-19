import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClerkClient } from '@clerk/backend';
import { ObjectId, type Db } from 'mongodb';
import type {
  AdminUserDetail,
  AdminUserListItem,
  AdminUsersListQuery,
  AdminUsersListResponse,
  PaginatedResponse,
  SubmissionDetail,
  SubmissionListItem,
} from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';
import {
  getSubmissionForUser,
  listSubmissionsForUser,
} from '../submissions/submission-query-helpers';
import {
  buildAnonymousUserProfile,
  hasEssaysForUser,
  isClerkNotFoundError,
} from './admin-user-profile-helpers';
import { resolveEffectiveSubscriptionRecord } from '../subscription/subscription-effective';

const FREE_PLAN = { tier: 'free', status: null, endDate: null } as const;
/** Cap Clerk search ids before intersecting with Mongo-sort universe. */
const CLERK_QUERY_ID_CAP = 500;
const CLERK_BATCH = 100;

type ClerkUserLike = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  imageUrl: string;
  createdAt: number;
  primaryEmailAddress?: { emailAddress: string } | null;
  emailAddresses?: Array<{ emailAddress: string }>;
};

type SubscriptionDoc = {
  userId: string;
  tier?: string;
  status?: string | null;
  endDate?: Date | string | null;
};

type LatestGrade = {
  userId: string;
  overallBand: number | null;
  lastGradedAt: Date | null;
};

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);
  private clerkClient: ReturnType<typeof createClerkClient>;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
  ) {
    this.clerkClient = createClerkClient({
      secretKey: this.configService.getOrThrow<string>('CLERK_SECRET_KEY'),
    });
  }

  /** Test seam: replace Clerk client without hitting the network. */
  setClerkClientForTests(client: ReturnType<typeof createClerkClient>): void {
    this.clerkClient = client;
  }

  async list(query: AdminUsersListQuery): Promise<AdminUsersListResponse> {
    const safePage = Math.max(query.page, 1);
    const safeLimit = Math.min(Math.max(query.limit, 1), 50);
    const sort = query.sort ?? 'createdAt';
    const q = query.q?.trim() || undefined;

    if (sort === 'createdAt') {
      return this.listClerkFirst(safePage, safeLimit, q);
    }
    return this.listMongoFirst(safePage, safeLimit, sort, q);
  }

  /**
   * Resolve a single admin user profile.
   * Clerk 404 falls back to a Mongo-only "Anonymous" profile when the user
   * has essays or grading results (same shape as the graded list universe).
   * Non-404 Clerk failures surface as BadGateway, never as a false NotFound.
   */
  async getUser(userId: string): Promise<AdminUserDetail> {
    let clerkUser: ClerkUserLike | undefined;
    try {
      clerkUser = (await this.clerkClient.users.getUser(
        userId,
      )) as unknown as ClerkUserLike;
    } catch (err) {
      if (!isClerkNotFoundError(err)) {
        this.logger.warn(`Clerk getUser failed for ${userId}`, err);
        throw new BadGatewayException(
          'Unable to resolve user from Clerk. Please try again.',
        );
      }
    }

    const [plans, grades] = await Promise.all([
      this.loadPlans([userId]),
      this.loadLatestGrades([userId]),
    ]);

    if (clerkUser) {
      return this.toItem(clerkUser, plans.get(userId), grades.get(userId));
    }

    const grade = grades.get(userId);
    const hasMongoIdentity =
      grade !== undefined || (await hasEssaysForUser(this.db, userId));
    if (!hasMongoIdentity) {
      throw new NotFoundException('User not found');
    }

    return buildAnonymousUserProfile(userId, plans.get(userId), grade);
  }

  async listSubmissions(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<SubmissionListItem>> {
    return listSubmissionsForUser(this.db, userId, page, limit);
  }

  async getSubmission(
    userId: string,
    submissionId: string,
  ): Promise<SubmissionDetail> {
    const detail = await getSubmissionForUser(this.db, userId, submissionId);
    const rawQuestionId = detail.essay.questionId;
    if (typeof rawQuestionId !== 'string' || !ObjectId.isValid(rawQuestionId)) {
      return { ...detail, questionImageUrl: null };
    }
    const question = await this.db
      .collection<{ _id: ObjectId; imageUrl?: unknown }>('writing_questions')
      .findOne(
        { _id: new ObjectId(rawQuestionId) },
        { projection: { imageUrl: 1 } },
      );
    const questionImageUrl =
      typeof question?.imageUrl === 'string' && question.imageUrl.length > 0
        ? question.imageUrl
        : null;
    return { ...detail, questionImageUrl };
  }

  private async listClerkFirst(
    page: number,
    limit: number,
    q?: string,
  ): Promise<AdminUsersListResponse> {
    const offset = (page - 1) * limit;
    // totalCount is Clerk account universe — UI must label via universe: 'clerk'.
    const response = await this.clerkClient.users.getUserList({
      limit,
      offset,
      orderBy: '-created_at',
      ...(q ? { query: q } : {}),
    });

    const users = response.data as unknown as ClerkUserLike[];
    const total = response.totalCount;
    const ids = users.map((u) => u.id);
    const [plans, grades] = await Promise.all([
      this.loadPlans(ids),
      this.loadLatestGrades(ids),
    ]);

    const items = users.map((user) =>
      this.toItem(user, plans.get(user.id), grades.get(user.id)),
    );

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      universe: 'clerk',
    };
  }

  private async listMongoFirst(
    page: number,
    limit: number,
    sort: 'lastGradedAt' | 'overallBand',
    q?: string,
  ): Promise<AdminUsersListResponse> {
    let filterIds: string[] | undefined;
    if (q) {
      filterIds = await this.resolveClerkQueryIds(q);
      if (filterIds.length === 0) {
        return {
          items: [],
          total: 0,
          page,
          limit,
          totalPages: 0,
          universe: 'graded',
        };
      }
    }

    const sortField = sort === 'overallBand' ? 'overallBand' : 'lastGradedAt';
    const skip = (page - 1) * limit;
    const matchStage =
      filterIds != null ? { $match: { userId: { $in: filterIds } } } : null;

    const pipeline: object[] = [
      ...(matchStage ? [matchStage] : []),
      { $sort: { userId: 1, gradedAt: -1 } },
      {
        $group: {
          _id: '$userId',
          overallBand: { $first: '$overallBand' },
          lastGradedAt: { $first: '$gradedAt' },
        },
      },
      { $sort: { [sortField]: -1, _id: 1 } },
      {
        $facet: {
          meta: [{ $count: 'total' }],
          page: [{ $skip: skip }, { $limit: limit }],
        },
      },
    ];

    const [facet] = await this.db
      .collection('grading_results')
      .aggregate(pipeline)
      .toArray();

    const total = (facet?.meta?.[0]?.total as number | undefined) ?? 0;
    const rows = (facet?.page ?? []) as Array<{
      _id: string;
      overallBand: number | null;
      lastGradedAt: Date | string | null;
    }>;

    const ids = rows.map((r) => r._id);
    const [clerkMap, plans] = await Promise.all([
      this.hydrateClerkUsers(ids),
      this.loadPlans(ids),
    ]);

    const items: AdminUserListItem[] = rows.map((row) => {
      const clerk = clerkMap.get(row._id);
      const lastGradedAt =
        row.lastGradedAt instanceof Date
          ? row.lastGradedAt.toISOString()
          : row.lastGradedAt
            ? new Date(row.lastGradedAt).toISOString()
            : null;
      const grade: LatestGrade = {
        userId: row._id,
        overallBand: typeof row.overallBand === 'number' ? row.overallBand : null,
        lastGradedAt:
          row.lastGradedAt instanceof Date
            ? row.lastGradedAt
            : row.lastGradedAt
              ? new Date(row.lastGradedAt)
              : null,
      };

      if (clerk) {
        return this.toItem(clerk, plans.get(row._id), grade);
      }

      return {
        userId: row._id,
        displayName: 'Anonymous',
        email: null,
        imageUrl: null,
        plan: plans.get(row._id) ?? { ...FREE_PLAN },
        overallBand: grade.overallBand,
        lastGradedAt,
        createdAt: lastGradedAt ?? '1970-01-01T00:00:00.000Z',
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      universe: 'graded',
    };
  }

  private async resolveClerkQueryIds(q: string): Promise<string[]> {
    const ids: string[] = [];
    let offset = 0;

    for (;;) {
      const response = await this.clerkClient.users.getUserList({
        query: q,
        limit: CLERK_BATCH,
        offset,
        orderBy: '-created_at',
      });
      const batch = response.data as unknown as ClerkUserLike[];
      for (const user of batch) {
        ids.push(user.id);
      }
      if (ids.length > CLERK_QUERY_ID_CAP) {
        throw new BadRequestException({
          message: 'query too broad',
          maxIds: CLERK_QUERY_ID_CAP,
        });
      }
      if (batch.length < CLERK_BATCH) break;
      offset += CLERK_BATCH;
    }

    return ids;
  }

  private async hydrateClerkUsers(
    userIds: string[],
  ): Promise<Map<string, ClerkUserLike>> {
    const map = new Map<string, ClerkUserLike>();
    if (userIds.length === 0) return map;

    for (let i = 0; i < userIds.length; i += CLERK_BATCH) {
      const batch = userIds.slice(i, i + CLERK_BATCH);
      try {
        const response = await this.clerkClient.users.getUserList({
          userId: batch,
          limit: batch.length,
        });
        for (const user of response.data as unknown as ClerkUserLike[]) {
          map.set(user.id, user);
        }
      } catch (err) {
        this.logger.warn('Clerk batch hydrate failed', err);
      }
    }

    return map;
  }

  private async loadPlans(
    userIds: string[],
  ): Promise<Map<string, AdminUserListItem['plan']>> {
    const map = new Map<string, AdminUserListItem['plan']>();
    if (userIds.length === 0) return map;

    const rows = (await this.db
      .collection('subscriptions')
      .find({ userId: { $in: userIds } })
      .toArray()) as unknown as SubscriptionDoc[];

    for (const row of rows) {
      const endDate =
        row.endDate instanceof Date
          ? row.endDate.toISOString()
          : row.endDate
            ? new Date(row.endDate).toISOString()
            : null;
      const effective = resolveEffectiveSubscriptionRecord(row);
      map.set(row.userId, {
        tier: effective.effectiveTier,
        status: effective.effectiveStatus,
        endDate,
      });
    }

    return map;
  }

  private async loadLatestGrades(
    userIds: string[],
  ): Promise<Map<string, LatestGrade>> {
    const map = new Map<string, LatestGrade>();
    if (userIds.length === 0) return map;

    const rows = await this.db
      .collection('grading_results')
      .aggregate([
        { $match: { userId: { $in: userIds } } },
        { $sort: { userId: 1, gradedAt: -1 } },
        {
          $group: {
            _id: '$userId',
            overallBand: { $first: '$overallBand' },
            lastGradedAt: { $first: '$gradedAt' },
          },
        },
      ])
      .toArray();

    for (const row of rows) {
      const userId = String(row._id);
      map.set(userId, {
        userId,
        overallBand: typeof row.overallBand === 'number' ? row.overallBand : null,
        lastGradedAt:
          row.lastGradedAt instanceof Date
            ? row.lastGradedAt
            : row.lastGradedAt
              ? new Date(row.lastGradedAt)
              : null,
      });
    }

    return map;
  }

  private toItem(
    user: ClerkUserLike,
    plan: AdminUserListItem['plan'] | undefined,
    grade: LatestGrade | undefined,
  ): AdminUserListItem {
    const email =
      user.primaryEmailAddress?.emailAddress ??
      user.emailAddresses?.[0]?.emailAddress ??
      null;
    const displayName =
      [user.firstName, user.lastName].filter(Boolean).join(' ') ||
      user.username ||
      email?.split('@')[0] ||
      'Anonymous';

    return {
      userId: user.id,
      displayName,
      email,
      imageUrl: user.imageUrl ?? null,
      plan: plan ?? { ...FREE_PLAN },
      overallBand: grade?.overallBand ?? null,
      lastGradedAt: grade?.lastGradedAt
        ? grade.lastGradedAt.toISOString()
        : null,
      createdAt: new Date(user.createdAt).toISOString(),
    };
  }
}
