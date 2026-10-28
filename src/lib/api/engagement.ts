/**
 * ErSathi DRF API client — bookmarks.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, type Paginated } from "./client";

export interface BookmarkedItem {
  id: string; // UUID — external-facing tables use uuid PKs
  user: string;
  /** Concrete target FKs — exactly one is set. */
  question: number | null;
  study_material: number | null;
  target_model: string; // "question" | "studymaterial"
  target_label: string;
  /** "Subject · Chapter N" when applicable; null otherwise. */
  target_context: string | null;
  created_at: string;
}

/** Friendly model name -> the concrete FK/query param it maps to. */
function bookmarkField(model: string): string | null {
  if (model === "question") return "question";
  if (model === "studymaterial" || model === "study_material")
    return "study_material";
  return null;
}

/** Bookmark state for one target — null when not bookmarked. */
export async function getBookmark(
  model: string,
  objectId: number
): Promise<BookmarkedItem | null> {
  const field = bookmarkField(model);
  if (!field) return null;
  const p = await api.get<Paginated<BookmarkedItem>>(
    `/bookmarks/?${field}=${objectId}`
  );
  return p.results[0] ?? null;
}

export async function createBookmark(
  model: string,
  objectId: number
): Promise<BookmarkedItem> {
  const field = bookmarkField(model);
  if (!field) throw new Error(`Cannot bookmark model: ${model}`);
  return api.post<BookmarkedItem>("/bookmarks/", { [field]: objectId });
}

export async function removeBookmark(id: string): Promise<void> {
  return api.delete<void>(`/bookmarks/${id}/`);
}

/* ------------------------------------------------------------------ */
/* Flags — content reports. One per user per target; staff triage only  */
/* sees a target once ESCALATION_THRESHOLD distinct users report it.    */
/* ------------------------------------------------------------------ */

export type FlagReason =
  | "wrong_answer"
  | "unclear"
  | "typo"
  | "inappropriate"
  | "other";

/** Reason choices, mirrored from engagement.FlaggedItem.Reason. */
export const FLAG_REASONS: readonly {
  value: FlagReason;
  label: string;
}[] = [
  { value: "wrong_answer", label: "Wrong answer" },
  { value: "unclear", label: "Unclear / poorly worded" },
  { value: "typo", label: "Typo / formatting" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Other" },
];

export interface FlaggedItem {
  id: string; // UUID
  user: string;
  question: number | null;
  comment: number | null;
  target_model: string;
  target_label: string;
  reason: FlagReason;
  detail: string;
  status: "open" | "reviewed" | "resolved" | "dismissed";
  /** OPEN reports on the same target — "1 of 3" progress for reporters. */
  open_flag_count: number | null;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

/** The caller's flag on a question, if they already reported it —
 *  non-staff are scoped to own flags; one flag per user per target
 *  means at most one row. */
export async function getMyFlag(questionId: number): Promise<FlaggedItem | null> {
  const p = await api.get<Paginated<FlaggedItem>>(
    `/flags/?question=${questionId}`
  );
  return p.results[0] ?? null;
}

/** All of a user's flags — for pages that render many question cards
 *  and would otherwise fire one getMyFlag per card. The user filter
 *  matters for staff, whose unscoped list includes everyone's flags. */
export async function listMyFlags(userId: string): Promise<FlaggedItem[]> {
  const p = await api.get<Paginated<FlaggedItem>>(
    `/flags/?user=${userId}&page_size=500`
  );
  return p.results;
}

export async function createFlag(
  questionId: number,
  reason: FlagReason,
  detail: string
): Promise<FlaggedItem> {
  return api.post<FlaggedItem>("/flags/", {
    question: questionId,
    reason,
    detail,
  });
}
