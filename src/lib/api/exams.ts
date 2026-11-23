/**
 * ErSathi DRF API client — exams, frozen papers, attempts.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, type Paginated } from "./client";

export type ExamType = "MOCK" | "SUBJECT" | "CHAPTER" | "PAST" | "ENTRANCE";
export type FeedbackMode = "timed" | "tutor";
export type ScoringRule = "all_or_nothing" | "partial_negative";
export type AttemptStatus = "in_progress" | "completed" | "abandoned";

export interface SectionItem {
  id: number;
  question: number;
  position: number;
  marks_override: string | null;
}

export interface SectionPool {
  id: number;
  chapters: number[];
  topics: number[];
  difficulty: string | null;
  question_type: string | null;
  draw_count: number;
  marks_per_question: string;
}

export interface ExamSection {
  id: number;
  title: string;
  instructions: string;
  position: number;
  kind: "fixed" | "pool";
  shuffle_questions: boolean;
  items: SectionItem[];
  pools: SectionPool[];
}

export interface Exam {
  id: string; // uuid
  title: string;
  description: string | null;
  exam_type: ExamType;
  program: number | null;
  duration: number; // minutes
  pass_score: number; // percentage
  scoring_rule: ScoringRule;
  negative_fraction: string;
  feedback_mode: FeedbackMode;
  shuffle_options: boolean;
  max_attempts: number;
  opens_at: string | null;
  closes_at: string | null;
  sections: ExamSection[];
  is_open: boolean;
}

export interface PaperOption {
  id: number;
  text: string;
}

export interface PaperQuestion {
  slot: number;
  marks: string;
  question_id: number;
  question_type: string;
  difficulty: string;
  text: string;
  options: PaperOption[];
  selected_option: number | null;
  answered_at: string | null;
  time_taken: number | null;
  /** null while grading is hidden (timed mode, pre-submit). */
  is_correct: boolean | null;
  marks_awarded: string | null;
  /** null while grading is hidden; revealed with is_correct. */
  correct_option: number | null;
  /** Why the answer is right — same reveal gate as correct_option. */
  explanation: string | null;
}

export interface ExamAttempt {
  id: string; // uuid
  attempt_no: number;
  mode: FeedbackMode;
  status: AttemptStatus;
  started_at: string;
  deadline: string | null;
  submitted_at: string | null;
  raw_score: string | null;
  total_marks: number;
  score_percentage: number;
  paper: PaperQuestion[];
}

export interface AnswerResult {
  slot: number;
  answered_at: string;
  /** tutor mode only. */
  is_correct?: boolean;
  correct_option?: number | null;
  explanation?: string | null;
}

/** Planned paper size — fixed sections contribute item count, pools their
 *  draw_count. */
export function examQuestionCount(exam: Exam): number {
  return exam.sections.reduce(
    (n, s) =>
      n +
      (s.kind === "fixed"
        ? s.items.length
        : s.pools.reduce((a, p) => a + p.draw_count, 0)),
    0
  );
}

export async function listExams(
  page = 1,
  examType?: ExamType
): Promise<Paginated<Exam>> {
  const type = examType ? `&exam_type=${examType}` : "";
  return api.get<Paginated<Exam>>(
    `/assessments/exams/?page_size=12&page=${page}${type}`
  );
}

export async function getExam(id: string): Promise<Exam> {
  return api.get<Exam>(`/assessments/exams/${id}/`);
}

export async function listExamAttempts(
  examId: string
): Promise<ExamAttempt[]> {
  const p = await api.get<Paginated<ExamAttempt>>(
    `/assessments/exams/${examId}/attempts/?page_size=50`
  );
  return p.results;
}

export async function getExamAttempt(
  examId: string,
  attemptId: string
): Promise<ExamAttempt> {
  return api.get<ExamAttempt>(`/assessments/exams/${examId}/attempts/${attemptId}/`);
}

export async function startExam(
  examId: string,
  mode: FeedbackMode
): Promise<ExamAttempt> {
  return api.post<ExamAttempt>(`/assessments/exams/${examId}/start/`, { mode });
}

export async function answerExamAttempt(
  examId: string,
  attemptId: string,
  payload: {
    slot: number;
    selected_option: number | null;
    time_taken?: number;
  }
): Promise<AnswerResult> {
  return api.post<AnswerResult>(
    `/assessments/exams/${examId}/attempts/${attemptId}/answer/`,
    payload
  );
}

export async function submitExamAttempt(
  examId: string,
  attemptId: string
): Promise<ExamAttempt> {
  return api.post<ExamAttempt>(
    `/assessments/exams/${examId}/attempts/${attemptId}/submit/`
  );
}
