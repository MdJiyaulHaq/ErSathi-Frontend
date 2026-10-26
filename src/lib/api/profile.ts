/**
 * ErSathi DRF API client — student profile.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api } from "./client";

export interface StudentProfilePayload {
  program: number;
  first_name?: string;
  last_name?: string;
  university?: string;
}

export async function createStudentProfile(
  payload: StudentProfilePayload
): Promise<void> {
  await api.post("/student-profiles/", payload);
}

export interface StudentProfilePatch {
  program?: number;
  first_name?: string;
  last_name?: string;
  university?: string;
  phone?: string;
  bio?: string;
  date_of_birth?: string | null;
  show_feedback_immediately?: boolean;
  practice_question_count?: number;
}

export async function updateMyProfile(
  patch: StudentProfilePatch
): Promise<StudentProfile> {
  return api.patch<StudentProfile>("/student-profiles/me/", patch);
}

/** Upload a profile photo (multipart). Returns the updated profile. */
export async function uploadAvatar(file: File): Promise<StudentProfile> {
  const form = new FormData();
  form.append("avatar", file);
  return api.patch<StudentProfile>("/student-profiles/me/", form);
}

export interface StudentProfile {
  id: number;
  user_id: string; // core.User is now UUID
  program: number;
  program_name: string;
  field_name: string;
  show_feedback_immediately: boolean;
  practice_question_count: number;
  first_name: string;
  last_name: string;
  university: string;
  phone: string;
  bio: string;
  /** YYYY-MM-DD, or null when unset */
  date_of_birth: string | null;
  /** Full URL when a photo is stored, else null */
  avatar: string | null;
}

/** Client-side mirror of the backend's REQUIRED_PROFILE_FIELDS —
 *  drives whether the profile editor renders folded or flat. */
export function isProfileComplete(p: StudentProfile | null): boolean {
  return Boolean(
    p?.first_name.trim() &&
      p.last_name.trim() &&
      p.university.trim() &&
      p.phone.trim()
  );
}

export async function getMyProfile(): Promise<StudentProfile | null> {
  try {
    return await api.get<StudentProfile>("/student-profiles/me/");
  } catch {
    return null;
  }
}
