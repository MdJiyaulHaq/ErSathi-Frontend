/**
 * ErSathi DRF API client — questions, practice draws, review queue.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, type Paginated } from "./client";

export interface AnswerOption {
  id: number;
  question: number;
  text: string;
  // Omitted for non-reviewers — answers stay server-side.
  is_correct?: boolean;
  position: number;
  shuffle: boolean;
}

export interface Question {
  id: number;
  question_type: string;
  stem: number | null;
  chapter: number;
  /** Review-queue context — serialized for every reader. */
  chapter_number?: number;
  chapter_title?: string;
  topic: number | null;
  text: string;
  explanation: string;
  marks: number;
  difficulty: string;
  status: string;
  created_by_username?: string;
  options: AnswerOption[];
}

/** Single question for the /practice?question= deep link (review a
 *  bookmarked question inside the normal session flow). */
export async function getQuestion(id: number): Promise<Question> {
  return api.get<Question>(`/questions/${id}/`);
}

/** Random published draw scoped to the caller's program (server-side). */
export async function practiceQuestions(opts: {
  count?: number;
  subject?: number;
  chapter?: number;
}): Promise<Question[]> {
  const params = new URLSearchParams({ count: String(opts.count ?? 10) });
  if (opts.subject) params.set("subject", String(opts.subject));
  if (opts.chapter) params.set("chapter", String(opts.chapter));
  return api.get<Question[]>(`/questions/practice/?${params}`);
}

export interface QuestionReview {
  id: number;
  question: number;
  step: number;
  reviewer: number;
  reviewer_username: string;
  decision: "approved" | "rejected";
  comment: string;
  created_at: string;
}

/** GET /questions/ — privileged bank list; `status=in_review` is the CM queue. */
export async function listQuestions(opts: {
  status?: string;
  ordering?: string;
  pageSize?: number;
  page?: number;
}): Promise<Paginated<Question>> {
  const params = new URLSearchParams({
    page_size: String(opts.pageSize ?? 50),
  });
  if (opts.status) params.set("status", opts.status);
  if (opts.ordering) params.set("ordering", opts.ordering);
  if (opts.page) params.set("page", String(opts.page));
  return api.get<Paginated<Question>>(`/questions/?${params}`);
}

/** POST /questions/{id}/reviews/ — record the gate decision. CM-only;
 *  the model enforces the daily cap, author≠reviewer, and
 *  comment-required-on-reject. */
export function reviewQuestion(
  id: number,
  payload: { decision: "approved" | "rejected"; comment?: string }
): Promise<QuestionReview> {
  return api.post<QuestionReview>(`/questions/${id}/reviews/`, payload);
}
