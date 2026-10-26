/**
 * ErSathi DRF API client — progress + attempt record types.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */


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
