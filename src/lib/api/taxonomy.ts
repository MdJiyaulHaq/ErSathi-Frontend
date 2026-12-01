/**
 * ErSathi DRF API client — program/subject/chapter taxonomy.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, type Paginated } from "./client";

export interface Field {
  id: number;
  name: string;
  slug: string;
}

export interface Program {
  id: number;
  name: string;
  code: string;
  field: number;
}

export async function listFields(): Promise<Field[]> {
  const p = await api.get<Paginated<Field>>("/fields/?page_size=50");
  return p.results;
}

export async function listPrograms(
  fieldId?: number,
  activeOnly = false
): Promise<Program[]> {
  const params = new URLSearchParams({ page_size: "100" });
  if (fieldId) params.set("field", String(fieldId));
  if (activeOnly) params.set("is_active", "true");
  const p = await api.get<Paginated<Program>>(
    `/programs/?${params.toString()}`
  );
  return p.results;
}

export interface Subject {
  id: number;
  name: string;
  code: string;
  is_core: boolean;
}

export interface Chapter {
  id: number;
  subject: number;
  title: string;
  chapter_number: number;
}

export async function getChapter(id: number): Promise<Chapter> {
  return api.get<Chapter>(`/chapters/${id}/`);
}

export async function listSubjects(programId?: number): Promise<Subject[]> {
  const p = await api.get<Paginated<Subject>>(
    `/subjects/?page_size=100${programId ? `&programs=${programId}` : ""}`
  );
  return p.results;
}

export async function listChapters(subjectId: number): Promise<Chapter[]> {
  const p = await api.get<Paginated<Chapter>>(
    `/subjects/${subjectId}/chapters/?page_size=100`
  );
  return p.results;
}
