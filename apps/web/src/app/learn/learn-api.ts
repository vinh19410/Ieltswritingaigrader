import {
  learnDraftSchema,
  learnModuleStateSchema,
  type CompleteLearnLessonRequest,
  type LearnDraft,
  type LearnLessonId,
  type LearnModuleState,
  type LearnTaskId,
  type SubmitLearnDraftRequest,
} from "@writebuddy/contracts";
import { queryOptions } from "@tanstack/react-query";
import { API_BASE_URL, ApiHttpError, authFetch, getAuthHeaders, type FetchOptions } from "../api-client";
import { parseQuotaHeaders, throwSubmitHttpError, type QuotaInfo } from "../grading-job-poller";

async function requestLearn(path: string, init: RequestInit = {}): Promise<Response> {
  return authFetch(`${API_BASE_URL}/learn${path}`, {
    ...init,
    headers: { ...(await getAuthHeaders()), ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
}

async function readOrThrow(res: Response): Promise<unknown> {
  if (!res.ok) throw new ApiHttpError(res.status, `API error: ${res.status}`);
  return res.json();
}

export async function fetchLearnModule({ signal }: FetchOptions = {}): Promise<LearnModuleState> {
  return learnModuleStateSchema.parse(await readOrThrow(await requestLearn("/module-1", { signal })));
}

export async function completeLearnLesson(
  lessonId: LearnLessonId,
  data: CompleteLearnLessonRequest,
): Promise<LearnModuleState> {
  const res = await requestLearn(`/lessons/${lessonId}/complete`, { method: "POST", body: JSON.stringify(data) });
  return learnModuleStateSchema.parse(await readOrThrow(res));
}

export interface SubmittedLearnDraft {
  /** Null while an earlier request for the same draft is still being graded. */
  draft: LearnDraft | null;
  quota: QuotaInfo | null;
}

export async function submitLearnDraft(
  taskId: LearnTaskId,
  data: SubmitLearnDraftRequest,
): Promise<SubmittedLearnDraft> {
  const res = await requestLearn(`/tasks/${taskId}/drafts`, { method: "POST", body: JSON.stringify(data) });
  if (!res.ok) await throwSubmitHttpError(res, "API error");
  const body: unknown = await res.json();
  return { draft: res.status === 202 ? null : learnDraftSchema.parse(body), quota: parseQuotaHeaders(res) };
}

export async function setLearnReminder(remindAt: string | null): Promise<void> {
  const init = remindAt ? { method: "PUT", body: JSON.stringify({ remindAt }) } : { method: "DELETE" };
  await readOrThrow(await requestLearn("/reminder", init));
}

const GRADING_POLL_MS = 3000;

/** Kept per learner: an answer that arrives after someone else signed in must not become theirs. */
export function learnModuleQueryOptions(userId: string | undefined) {
  return queryOptions({
    queryKey: ["learn", "module-1", userId] as const,
    queryFn: ({ signal }) => fetchLearnModule({ signal }),
    retry: 1,
    staleTime: 30 * 1000,
    refetchInterval: ({ state }) => (state.data?.gradingDraft ? GRADING_POLL_MS : false),
  });
}
