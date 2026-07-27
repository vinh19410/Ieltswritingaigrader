import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import {
  type SubmissionListItem,
  type SubmissionDetail,
  type PaginatedResponse,
} from '@writebuddy/contracts';
import {
  getSubmissionForUser,
  listSubmissionsForUser,
} from './submission-query-helpers';

@Injectable()
export class SubmissionsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async findAll(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<SubmissionListItem>> {
    return listSubmissionsForUser(this.db, userId, page, limit);
  }

  async findByQuestion(
    userId: string,
    questionId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<SubmissionListItem>> {
    return listSubmissionsForUser(this.db, userId, page, limit, { questionId });
  }

  async findOne(userId: string, submissionId: string): Promise<SubmissionDetail> {
    return getSubmissionForUser(this.db, userId, submissionId);
  }
}
