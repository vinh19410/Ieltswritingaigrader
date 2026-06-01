import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { calculateSM2, mapAnswerToQuality } from './sm2-algorithm';
import { DrillGamificationService } from './drill-gamification.service';

@Injectable()
export class DrillProgressService {
  private readonly logger = new Logger(DrillProgressService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly gamificationService: DrillGamificationService,
  ) {}

  async submitAnswer(
    userId: string,
    questionId: string,
    userAnswer: string,
    timeTakenMs?: number,
  ) {
    const question = await this.db
      .collection('drill_questions')
      .findOne({ _id: new ObjectId(questionId) });

    if (!question) throw new NotFoundException('Drill question not found');

    const isCorrect = this.evaluateAnswer(
      question.type as string,
      userAnswer,
      question.correctAnswer as string,
    );

    const quality = mapAnswerToQuality(isCorrect, timeTakenMs);

    const existing = await this.db
      .collection('drill_progress')
      .findOne({ userId, questionId });

    const prevState = {
      repetitions: (existing?.repetitions as number) ?? 0,
      easeFactor: (existing?.easeFactor as number) ?? 2.5,
      interval: (existing?.interval as number) ?? 0,
    };

    const sm2Result = calculateSM2({ quality, ...prevState });

    await this.db.collection('drill_progress').updateOne(
      { userId, questionId },
      {
        $set: {
          easeFactor: sm2Result.easeFactor,
          interval: sm2Result.interval,
          repetitions: sm2Result.repetitions,
          nextReviewAt: sm2Result.nextReviewAt,
          mastered: sm2Result.mastered,
          lastAttemptAt: new Date(),
        },
        $inc: {
          attempts: 1,
          ...(isCorrect ? { correctCount: 1 } : {}),
        },
        $setOnInsert: { userId, questionId },
      },
      { upsert: true },
    );

    const xpEarned = await this.gamificationService.awardXp(
      userId,
      question.difficulty as number,
      isCorrect,
    );
    await this.gamificationService.updateStreak(userId);
    const newBadges = await this.gamificationService.checkBadges(userId);

    if (sm2Result.mastered) {
      await this.updateCategoryMastery(userId, question.category as string);
    }

    return {
      isCorrect,
      correctAnswer: question.correctAnswer as string,
      explanation: question.explanation as string,
      xpEarned,
      newBadges,
    };
  }

  async getReviewQueue(userId: string, limit: number) {
    const dueProgress = await this.db
      .collection('drill_progress')
      .find({
        userId,
        mastered: { $ne: true },
        nextReviewAt: { $lte: new Date() },
      })
      .sort({ nextReviewAt: 1 })
      .limit(limit)
      .toArray();

    if (dueProgress.length === 0) return [];

    const questionIds = dueProgress.map((p) => new ObjectId(p.questionId as string));
    const questions = await this.db
      .collection('drill_questions')
      .find({ _id: { $in: questionIds } })
      .toArray();

    return questions;
  }

  private evaluateAnswer(type: string, userAnswer: string, correctAnswer: string): boolean {
    const normalize = (s: string) => s.trim().toLowerCase();

    switch (type) {
      case 'mcq':
        return normalize(userAnswer) === normalize(correctAnswer);
      case 'fill_blank':
        return normalize(userAnswer) === normalize(correctAnswer);
      case 'error_correction':
        return normalize(userAnswer) === normalize(correctAnswer);
      default:
        return false;
    }
  }

  private async updateCategoryMastery(userId: string, category: string) {
    const totalInCategory = await this.db
      .collection('drill_progress')
      .countDocuments({ userId, questionId: { $regex: '' } });

    const masteredInCategory = await this.db
      .collection('drill_progress')
      .countDocuments({ userId, mastered: true });

    // Approximate mastery percentage based on all user progress
    const percentage = totalInCategory > 0
      ? Math.round((masteredInCategory / totalInCategory) * 100)
      : 0;

    await this.db.collection('drill_user_stats').updateOne(
      { userId },
      { $set: { [`categoryMastery.${category}`]: percentage } },
      { upsert: true },
    );
  }
}
