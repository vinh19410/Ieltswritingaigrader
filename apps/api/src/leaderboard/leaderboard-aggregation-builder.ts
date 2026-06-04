import type { Document } from 'mongodb';
import type { LeaderboardPeriod, LeaderboardTask } from '@writebuddy/contracts';

export function getDateFilterForPeriod(period: LeaderboardPeriod): Record<string, any> {
  if (period === 'all_time') return {};
  const now = new Date();
  const days = period === 'weekly' ? 7 : 30;
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { gradedAt: { $gte: since } };
}

export function buildTaskMatchStage(task: LeaderboardTask): Record<string, any> {
  if (task === 'all') return {};
  return { task };
}

export function buildHighestBandPipeline(
  period: LeaderboardPeriod,
  task: LeaderboardTask,
  skip: number,
  limit: number,
): Document[] {
  const matchStage: Record<string, any> = {
    ...getDateFilterForPeriod(period),
    ...buildTaskMatchStage(task),
  };

  return [
    ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
    {
      $group: {
        _id: '$userId',
        maxBand: { $max: '$overallBand' },
        totalSubmissions: { $sum: 1 },
      },
    },
    { $match: { totalSubmissions: { $gte: 3 } } },
    { $sort: { maxBand: -1, totalSubmissions: -1 } },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: 'count' }],
      },
    },
  ];
}

export function buildMostImprovedPipeline(
  period: LeaderboardPeriod,
  task: LeaderboardTask,
  skip: number,
  limit: number,
): Document[] {
  const matchStage: Record<string, any> = {
    ...getDateFilterForPeriod(period),
    ...buildTaskMatchStage(task),
  };

  return [
    ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
    { $sort: { gradedAt: 1 } },
    {
      $group: {
        _id: '$userId',
        firstBand: { $first: '$overallBand' },
        lastBand: { $last: '$overallBand' },
        totalSubmissions: { $sum: 1 },
      },
    },
    { $match: { totalSubmissions: { $gte: 2 } } },
    { $addFields: { improvement: { $subtract: ['$lastBand', '$firstBand'] } } },
    { $match: { improvement: { $gte: 0 } } },
    { $sort: { improvement: -1, totalSubmissions: -1 } },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: 'count' }],
      },
    },
  ];
}

export function buildMostActivePipeline(
  period: LeaderboardPeriod,
  task: LeaderboardTask,
  skip: number,
  limit: number,
): Document[] {
  const matchStage: Record<string, any> = {
    ...getDateFilterForPeriod(period),
    ...buildTaskMatchStage(task),
    overallBand: { $gte: 4.0 },
  };

  return [
    { $match: matchStage },
    {
      $group: {
        _id: '$userId',
        totalSubmissions: { $sum: 1 },
      },
    },
    { $match: { totalSubmissions: { $gte: 3 } } },
    { $sort: { totalSubmissions: -1 } },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: 'count' }],
      },
    },
  ];
}
