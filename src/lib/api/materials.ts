/**
 * ErSathi DRF API client — study materials.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, type Paginated } from "./client";

export type MaterialType =
  | "NOTE"
  | "SYLLABUS"
  | "VIDEO"
  | "PAST_PAPER"
  | "PRACTICE_SET";

export interface StudyMaterial {
  id: number;
  bookmark_id: string | null;
  title: string;
  description: string;
  material_type: MaterialType;
  /** Scope — exactly one is set: chapter, subject, or program. */
  chapter: number | null;
  chapter_title: string | null;
  subject: number | null;
  /** Resolved label — chapter materials show their parent subject. */
  subject_title: string | null;
  program: number | null;
  program_title: string | null;
  /** Absolute file URL, or null when the material is an external link. */
  file: string | null;
  file_name: string | null;
  extension: string | null;
  external_url: string;
  is_active: boolean;
}

export interface MaterialFilters {
  material_type?: MaterialType;
  chapter?: number;
  /** Matches subject-scoped AND chapter materials under the subject. */
  subject?: number;
  program?: number;
  search?: string;
  page?: number;
}

export async function listMaterials(
  filters: MaterialFilters = {}
): Promise<Paginated<StudyMaterial>> {
  const params = new URLSearchParams({ page_size: "24" });
  for (const [key, val] of Object.entries(filters)) {
    if (val !== undefined && val !== "") params.set(key, String(val));
  }
  return api.get<Paginated<StudyMaterial>>(
    `/study-materials/?${params.toString()}`
  );
}
