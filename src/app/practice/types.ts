import type { Question, QuestionAttempt } from "@/lib/api";

export interface Result {
  attempt: QuestionAttempt;
  correctOptionId: number | null;
}

export interface HistoryItem {
  question: Question;
  pickedId: number;
  attempt: QuestionAttempt;
  correctOptionId: number | null;
}

export type Stage = "picker" | "subjects" | "chapters" | "session";
export type PickMode = "subject" | "chapter";

export interface Scope {
  subject?: number;
  chapter?: number;
  label: string;
}
