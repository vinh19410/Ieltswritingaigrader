import {
  aiUsageLogs,
  authUsers,
  createD1Client,
  essays,
  feedback,
  gradingResults,
  gradingRewrites,
  learnAnswers,
  learnDrafts,
  learnLessons,
  learnReminders,
  shareComments,
  submissionShares,
  subscriptions,
  telemetryWaitEvents,
  throttleConfig,
  userDailyQuotas,
  userProgressStats,
  users,
  userSettings,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import type { WorkerDeps } from '../src/types';
import { FIXED_NOW } from './fixtures';

export const JSON_HEADERS = { 'content-type': 'application/json' };

export const TOKEN_TO_USER: Record<string, string> = {
  'tok-u1': 'user_1',
  'tok-u2': 'user_2',
  'tok-u3': 'user_3',
};

export function authHeaders(token: keyof typeof TOKEN_TO_USER = 'tok-u1') {
  return { authorization: `Bearer ${token}`, ...JSON_HEADERS };
}

export function makeUserTestDeps(overrides: Partial<WorkerDeps> = {}): WorkerDeps {
  return {
    verifyAuthToken: async (token) => {
      const sub = TOKEN_TO_USER[token];
      return sub ? { sub } : null;
    },
    getUserProfile: async (userId) => ({
      displayName: `Profile ${userId}`,
      avatarUrl: `https://img.example.com/${userId}.png`,
    }),
    now: () => new Date(FIXED_NOW),
    ...overrides,
  };
}

export function spyD1WritesAndModes(baseEnv: WorkerEnv) {
  const modes: string[] = [];
  const writeSqls: string[] = [];
  const wrapTarget = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(obj, prop, receiver) {
        if (prop === 'withSession') {
          return (mode?: string) => {
            modes.push(mode ?? 'default');
            const fn = Reflect.get(obj, prop, receiver) as ((m?: string) => object) | undefined;
            return fn ? wrapTarget(fn.call(obj, mode)) : wrapTarget(obj);
          };
        }
        if (prop === 'prepare') {
          return (query: string) => {
            if (/^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(query)) {
              writeSqls.push(query);
            }
            const fn = Reflect.get(obj, prop, receiver) as (q: string) => unknown;
            return fn.call(obj, query);
          };
        }
        const value = Reflect.get(obj, prop, receiver);
        return typeof value === 'function' ? value.bind(obj) : value;
      },
    });
  return { modes, writeSqls, env: { ...baseEnv, DB: wrapTarget(baseEnv.DB) } as WorkerEnv };
}

export async function clearUserTables(dbBinding: D1Database) {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.delete(shareComments);
  await db.delete(submissionShares);
  await db.delete(gradingRewrites);
  await db.delete(gradingResults);
  await db.delete(essays);
  await db.delete(userProgressStats);
  await db.delete(userSettings);
  await db.delete(subscriptions);
  await db.delete(users);
  await db.delete(authUsers);
  await db.delete(userDailyQuotas);
  await db.delete(throttleConfig);
  await db.delete(feedback);
  await db.delete(aiUsageLogs);
  await db.delete(telemetryWaitEvents);
  await db.delete(learnAnswers);
  await db.delete(learnDrafts);
  await db.delete(learnLessons);
  await db.delete(learnReminders);
}

export function buildGradingResultJson(band = 6.5) {
  const criterion = {
    band,
    description: 'Clear response with minor slips.',
    strengths: ['Good structure'],
    weaknesses: ['Limited lexical variety'],
    suggestions: ['Use more precise collocations'],
  };
  return JSON.stringify({
    overallBand: band,
    taskResponse: criterion,
    coherenceCohesion: criterion,
    lexicalResource: criterion,
    grammaticalRange: criterion,
    errors: [],
    wordCount: 265,
  });
}

export function buildReplayableRewriteFixture() {
  const phrases = [
    'broaden access', 'digital literacy', 'flexible schedule', 'academic focus',
    'direct mentorship', 'peer debate', 'commuting costs', 'blended model',
    'lasting impact', 'practical skills',
  ];
  const rewrite = [
    `Online study can ${phrases[0]} and improve ${phrases[1]} for learners worldwide.`,
    `A ${phrases[2]} helps adults cut ${phrases[6]} while maintaining ${phrases[3]}.`,
    `However, classrooms foster ${phrases[4]} and active ${phrases[5]} among peers.`,
    `Therefore, a ${phrases[7]} creates ${phrases[8]} and builds ${phrases[9]}.`,
  ].join('\n\n');

  return {
    rewriteJson: JSON.stringify({
      fullEssayRewrite: rewrite,
      improvedEssayCollocations: phrases.map((phrase, idx) => ({
        phrase,
        phonetic: `/fəʊˈnɛtɪk${idx}/`,
        meaningVi: `nghĩa ${idx + 1}`,
      })),
    }),
    scoreMetaJson: JSON.stringify({
      upgradedBands: {
        taskResponse: 8,
        coherenceCohesion: 8,
        lexicalResource: 8,
        grammaticalRange: 8,
      },
      upgradedOverallBand: 8,
      wordCount: 280,
    }),
  };
}
