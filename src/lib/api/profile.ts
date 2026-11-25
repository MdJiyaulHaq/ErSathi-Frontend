/**
 * ErSathi DRF API client — student profile.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, getAccessToken } from "./client";

const PROFILE_CACHE_TTL = 30_000;

let profileCache: {
  token: string | null;
  profile: StudentProfile;
  expiresAt: number;
} | null = null;
let profileRequest: {
  token: string | null;
  promise: Promise<StudentProfile | null>;
} | null = null;
let profileGeneration = 0;

function invalidateProfileCache() {
  profileGeneration += 1;
  profileCache = null;
  profileRequest = null;
}

function cacheProfile(token: string | null, profile: StudentProfile) {
  profileGeneration += 1;
  profileCache = {
    token,
    profile,
    expiresAt: Date.now() + PROFILE_CACHE_TTL,
  };
  profileRequest = null;
}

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
  invalidateProfileCache();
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
  const token = getAccessToken();
  const profile = await api.patch<StudentProfile>("/student-profiles/me/", patch);
  if (token === getAccessToken()) cacheProfile(token, profile);
  return profile;
}

/** Upload a profile photo (multipart). Returns the updated profile. */
export async function uploadAvatar(file: File): Promise<StudentProfile> {
  const form = new FormData();
  form.append("avatar", file);
  const token = getAccessToken();
  const profile = await api.patch<StudentProfile>("/student-profiles/me/", form);
  if (token === getAccessToken()) cacheProfile(token, profile);
  return profile;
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
  const token = getAccessToken();
  if (
    profileCache &&
    profileCache.token === token &&
    profileCache.expiresAt > Date.now()
  ) {
    return profileCache.profile;
  }
  if (profileRequest?.token === token) return profileRequest.promise;

  const generation = profileGeneration;
  const promise = api
    .get<StudentProfile>("/student-profiles/me/")
    .then((profile) => {
      if (
        generation === profileGeneration &&
        token === getAccessToken()
      ) {
        profileCache = {
          token,
          profile,
          expiresAt: Date.now() + PROFILE_CACHE_TTL,
        };
      }
      return profile;
    })
    .catch(() => null);
  const pending = { token, promise };
  profileRequest = pending;
  void promise.then(() => {
    if (profileRequest === pending) profileRequest = null;
  });
  return promise;
}
