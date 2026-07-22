import { Injectable, Inject, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import {
  vocabularyResultSchema,
  type VocabularyDirection,
  type VocabularyLookupResponse,
} from '@writebuddy/contracts';

@Injectable()
export class VocabularyService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async lookup(word: string, direction: VocabularyDirection): Promise<VocabularyLookupResponse> {
    const normalizedWord = word.trim().toLowerCase();
    const collection = this.db.collection('vocabulary_cache');

    const cached = await collection.findOne({ word: normalizedWord, direction });
    if (!cached) {
      throw new NotFoundException('Từ này chưa có trong từ điển');
    }

    const { _id, createdAt, ...result } = cached;
    const parsed = vocabularyResultSchema.safeParse(result);
    if (!parsed.success) {
      throw new InternalServerErrorException('Cached vocabulary entry is invalid');
    }

    return { cached: true, result: parsed.data };
  }
}
