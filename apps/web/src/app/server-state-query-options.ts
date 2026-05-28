import { queryOptions } from "@tanstack/react-query";
import { fetchWritingGuide, fetchWritingQuestion, fetchWritingQuestions, type FetchWritingQuestionsParams } from "./api-client";

function shouldFetchWritingGuide(questionId: string | null | undefined) {
  return Boolean(questionId && questionId !== "custom" && !questionId.startsWith("fallback-"));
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
