/**
 * ErSathi DRF API client — progress + attempt record types.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, type Paginated } from "./client";


export interface ChapterProgress {
  id: number;
  user: number;
  chapter: number;
  chapter_title: string;
  chapter_number: number;
  subject_name: string;
  completion_percentage: number;
  start_date: string;
  completion_date: string | null;
  last_accessed: string;
}

export interface QuestionAttempt {
  id: number;
  user: number;
  question: number;
  selected_answer: number;
  is_correct: boolean;
  // Server reveals the right answer only after grading.
  correct_option: number | null;
  source: string;
  answered_at: string;
  time_taken: number | null;
}

export interface TodayProgress {
  date: string;
  target: number;
  answered: number;
  correct: number;
  remaining: number;
  goal_met: boolean;
  is_active: boolean;
}

export interface PracticeSession {
  /** UUID primary key — sessions are the only non-int ids here. */
  id: string;
  user: number;
  /** Scope snapshot — null means "any" (e.g. quick practice). */
  subject: number | null;
  chapter: number | null;
  topic: number | null;
  /** Server-resolved display labels — null when unscoped. */
  subject_label: string | null;
  chapter_label: string | null;
  difficulty: string;
  /** How many questions the sitting started with. */
  question_count: number;
  /** User's feedback-mode pref at start. */
  feedback_immediately: boolean;
  status: "in_progress" | "completed" | "abandoned";
  /** Scorecard — derived from the linked attempts, never stored. */
  answered_count: number;
  correct_count: number;
  started_at: string;
  completed_at: string | null;
}

/** Recent sessions, newest first (model ordering = -started_at).
 *  Returns the envelope so callers can paginate (Load More). */
export function listPracticeSessions(
  pageSize = 5,
  page = 1
): Promise<Paginated<PracticeSession>> {
  return api.get<Paginated<PracticeSession>>(
    `/progress/practice-sessions/?page_size=${pageSize}&page=${page}`
  );
}

export function createPracticeSession(payload: {
  question_count: number;
  subject?: number;
  chapter?: number;
  topic?: number;
  difficulty?: string;
}): Promise<PracticeSession> {
  return api.post("/progress/practice-sessions/", payload);
}

export function finishPracticeSession(id: string): Promise<PracticeSession> {
  return api.post(`/progress/practice-sessions/${id}/finish/`);
}

export function abandonPracticeSession(id: string): Promise<PracticeSession> {
  return api.post(`/progress/practice-sessions/${id}/abandon/`);
}
