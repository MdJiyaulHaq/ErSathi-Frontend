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
