import { queryOptions } from "@tanstack/react-query";
import { fetchWritingGuide, fetchWritingQuestion, fetchWritingQuestions, fetchSubmissions, fetchQuestionSubmissions, fetchSubmissionDetail, fetchTrackingProgress, fetchUserSettings, fetchOnboardingStatus, fetchQuota, fetchLeaderboard, fetchCollocations, fetchSampleEssay, fetchSubmissionShareState, fetchSharedSubmission, fetchSharedComments, fetchAdminUser, fetchAdminUserSubmissions, fetchAdminUserSubmissionDetail, fetchAdminQuestions, fetchAdminQuestion, getAdminCrawlStatus, type FetchWritingQuestionsParams } from "./api-client";
import type { LeaderboardTab, LeaderboardPeriod, LeaderboardTask, AdminWritingQuestionsListQuery } from "@writebuddy/contracts";

function shouldFetchWritingGuide(questionId: string | null | undefined) {
  return Boolean(questionId && questionId !== "custom" && !questionId.startsWith("fallback-"));
}

export const SAMPLE_ESSAY_STALE_TIME_MS = 5 * 60 * 1000;

export function isSampleEssayCacheFresh(dataUpdatedAt: number | undefined, now = Date.now()) {
  return Boolean(dataUpdatedAt && now - dataUpdatedAt < SAMPLE_ESSAY_STALE_TIME_MS);
}

export function writingQuestionsQueryOptions(params: FetchWritingQuestionsParams) {
  return queryOptions({
    queryKey: ["writing-questions", params] as const,
    queryFn: ({ signal }) => fetchWritingQuestions(params, { signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function writingQuestionQueryOptions(id: string) {
  return queryOptions({
    queryKey: ["writing-question", id] as const,
    queryFn: ({ signal }) => fetchWritingQuestion(id, { signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function writingGuideQueryOptions(questionId: string | null | undefined) {
  const enabled = shouldFetchWritingGuide(questionId);

  return queryOptions({
    queryKey: ["writing-guide", questionId] as const,
    queryFn: ({ signal }) => {
      if (!questionId) throw new Error("Question id is required.");
      return fetchWritingGuide(questionId, { signal });
    },
    enabled,
    retry: false,
    staleTime: 30 * 60 * 1000,
  });
}

export function sampleEssayQueryOptions(questionId: string) {
  return queryOptions({
    queryKey: ["sample-essay", questionId] as const,
    queryFn: ({ signal }) => fetchSampleEssay(questionId, { signal }),
    enabled: false,
    retry: false,
    staleTime: SAMPLE_ESSAY_STALE_TIME_MS,
  });
}

export function submissionsQueryOptions(page: number, limit: number) {
  return queryOptions({
    queryKey: ["submissions", page, limit] as const,
    queryFn: ({ signal }) => fetchSubmissions({ page, limit }, { signal }),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function questionSubmissionsQueryOptions(questionId: string, page: number, limit: number) {
  return queryOptions({
    queryKey: ["submissions", "question", questionId, page, limit] as const,
    queryFn: ({ signal }) => fetchQuestionSubmissions(questionId, { page, limit }, { signal }),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function submissionDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: ["submission", id] as const,
    queryFn: ({ signal }) => fetchSubmissionDetail(id, { signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function submissionShareStateQueryOptions(submissionId: string) {
  return queryOptions({
    queryKey: ["submission-share", submissionId] as const,
    queryFn: ({ signal }) => fetchSubmissionShareState(submissionId, { signal }),
    retry: false,
    staleTime: 30 * 1000,
  });
}

export function sharedSubmissionQueryOptions(shareToken: string) {
  return queryOptions({
    queryKey: ["shared-submission", shareToken] as const,
    queryFn: ({ signal }) => fetchSharedSubmission(shareToken, { signal }),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function sharedCommentsQueryOptions(shareToken: string, page = 1) {
  return queryOptions({
    queryKey: ["shared-comments", shareToken, page] as const,
    queryFn: ({ signal }) => fetchSharedComments(shareToken, { page, limit: 20 }, { signal }),
    retry: false,
    staleTime: 30 * 1000,
  });
}

export function trackingProgressQueryOptions() {
  return queryOptions({
    queryKey: ['tracking', 'progress'] as const,
    queryFn: ({ signal }) => fetchTrackingProgress({ signal }),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function userSettingsQueryOptions() {
  return queryOptions({
    queryKey: ['user-settings'] as const,
    queryFn: ({ signal }) => fetchUserSettings({ signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function onboardingStatusQueryOptions() {
  return queryOptions({
    queryKey: ['onboarding', 'status'] as const,
    queryFn: ({ signal }) => fetchOnboardingStatus({ signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function quotaQueryOptions() {
  return queryOptions({
    queryKey: ['quota'] as const,
    queryFn: ({ signal }) => fetchQuota({ signal }),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function leaderboardQueryOptions(
  tab: LeaderboardTab,
  period: LeaderboardPeriod,
  task: LeaderboardTask,
  skip: number,
) {
  return queryOptions({
    queryKey: ['leaderboard', tab, period, task, skip] as const,
    queryFn: ({ signal }) => fetchLeaderboard({ tab, period, task, skip }, { signal }),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function adminUserQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ["admin", "user", userId] as const,
    queryFn: ({ signal }) => fetchAdminUser(userId, { signal }),
    retry: false,
    staleTime: 30 * 1000,
  });
}

export function adminUserSubmissionsQueryOptions(userId: string, page: number, limit: number) {
  return queryOptions({
    queryKey: ["admin", "user", userId, "submissions", page, limit] as const,
    queryFn: ({ signal }) => fetchAdminUserSubmissions(userId, { page, limit }, { signal }),
    retry: false,
    staleTime: 30 * 1000,
  });
}

export function adminUserSubmissionDetailQueryOptions(userId: string, submissionId: string) {
  return queryOptions({
    queryKey: ["admin", "user", userId, "submission", submissionId] as const,
    queryFn: ({ signal }) => fetchAdminUserSubmissionDetail(userId, submissionId, { signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function adminQuestionsQueryOptions(params: Partial<AdminWritingQuestionsListQuery>) {
  return queryOptions({
    queryKey: ["admin", "questions", params] as const,
    queryFn: ({ signal }) => fetchAdminQuestions(params, { signal }),
    retry: false,
    staleTime: 30 * 1000,
  });
}

/**
 * Single admin question detail. Key is intentionally the singular
 * `["admin", "question", id]` so the plural list prefix
 * `["admin", "questions"]` never invalidates it (TanStack prefix match) —
 * detail invalidation goes through `invalidateQuestion(id)`.
 */
export function adminQuestionQueryOptions(id: string) {
  return queryOptions({
    queryKey: ["admin", "question", id] as const,
    queryFn: ({ signal }) => fetchAdminQuestion(id, { signal }),
    retry: false,
    staleTime: 30 * 1000,
  });
}

/** Polls ~4s while a crawl (cron or manual) is running; stops polling once idle. */
export function adminCrawlStatusQueryOptions() {
  return queryOptions({
    queryKey: ["admin", "crawl-status"] as const,
    queryFn: ({ signal }) => getAdminCrawlStatus({ signal }),
    retry: false,
    refetchInterval: (query) => (query.state.data?.running ? 4000 : false),
  });
}

export function collocationSuggestionsQueryOptions(questionId: string | null | undefined) {
  const enabled = Boolean(questionId && questionId !== "custom" && !questionId.startsWith("fallback-"));

  return queryOptions({
    queryKey: ['collocations', questionId] as const,
    queryFn: ({ signal }) => {
      if (!questionId) throw new Error('Question id required');
      return fetchCollocations(questionId, { signal });
    },
    enabled,
    retry: false,
    staleTime: 30 * 60 * 1000,
  });
}
