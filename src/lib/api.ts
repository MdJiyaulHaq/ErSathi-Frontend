/**
 * Thin client for the ErSathi DRF API (JWT auth via djoser).
 *
 * Tokens live in localStorage for development convenience — swap to
 * httpOnly cookies before production. Refresh-on-401 retries once.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const BASE = `${API_URL}/api/v1`;

const ACCESS_KEY = "ersathi.access";
const REFRESH_KEY = "ersathi.refresh";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(access: string, refresh?: string) {
  localStorage.setItem(ACCESS_KEY, access);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(`API ${status}`);
    this.status = status;
    this.body = body;
  }
}

async function refreshAccessToken(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  const res = await fetch(`${BASE}/auth/jwt/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) {
    clearTokens();
    return false;
  }
  const data = (await res.json()) as { access: string };
  setTokens(data.access);
  return true;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** skip the Authorization header (public endpoints) */
  anonymous?: boolean;
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
  retried = false
): Promise<T> {
  // FormData bodies (file uploads) pass through untouched — the
  // browser sets the multipart Content-Type with its boundary.
  const isForm = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isForm ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string>),
  };
  if (!options.anonymous) {
    const token = getAccessToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
    body:
      options.body !== undefined
        ? isForm
          ? (options.body as BodyInit)
          : JSON.stringify(options.body)
        : undefined,
  });

  if (res.status === 401 && !options.anonymous && !retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return request<T>(path, options, true);
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "DELETE" }),
};

/** DRF paginated envelope used by every list endpoint. */
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/* ---- auth ---- */

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export async function register(payload: RegisterPayload): Promise<void> {
  await api.post("/auth/users/", payload, { anonymous: true });
}

export async function login(
  username: string,
  password: string
): Promise<AuthTokens> {
  const tokens = await api.post<AuthTokens>(
    "/auth/jwt/create/",
    { username, password },
    { anonymous: true }
  );
  setTokens(tokens.access, tokens.refresh);
  return tokens;
}

export async function logout() {
  clearTokens();
}

export interface CurrentUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
}

export function getCurrentUser(): Promise<CurrentUser> {
  return api.get<CurrentUser>("/auth/users/me/");
}

/* ---- domain types ---- */

export interface Streak {
  id: number;
  user: number;
  current_count: number;
  longest_count: number;
  last_active_date: string;
}

export interface LeaderboardRow {
  id: number;
  user: number;
  user_name: string;
  avatar_url: string | null;
  period: "all_time" | "weekly" | "monthly";
  period_key: string;
  total_points: number;
  last_updated: string;
}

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

export interface NotificationItem {
  id: number;
  type: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
  read_at: string | null;
}

export interface AnswerOption {
  id: number;
  question: number;
  text: string;
  // Omitted for non-reviewers — answers stay server-side.
  is_correct?: boolean;
  position: number;
  shuffle: boolean;
}

export interface Question {
  id: number;
  question_type: string;
  stem: number | null;
  chapter: number;
  topic: number | null;
  text: string;
  explanation: string;
  marks: number;
  difficulty: string;
  status: string;
  options: AnswerOption[];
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

export interface BookmarkedItem {
  id: string; // UUID — external-facing tables use uuid PKs
  user: string;
  content_type: number;
  object_id: number;
  target_model: string;
  target_label: string;
  /** "Subject · Chapter N" when applicable; null otherwise. */
  target_context: string | null;
  created_at: string;
}

/** Bookmark state for one target — null when not bookmarked. */
export async function getBookmark(
  model: string,
  objectId: number
): Promise<BookmarkedItem | null> {
  const p = await api.get<Paginated<BookmarkedItem>>(
    `/bookmarks/?model=${encodeURIComponent(model)}&object_id=${objectId}`
  );
  return p.results[0] ?? null;
}

export async function createBookmark(
  model: string,
  objectId: number
): Promise<BookmarkedItem> {
  return api.post<BookmarkedItem>("/bookmarks/", {
    model,
    object_id: objectId,
  });
}

export async function removeBookmark(id: string): Promise<void> {
  return api.delete<void>(`/bookmarks/${id}/`);
}

/** Single question for the /practice?question= deep link (review a
 *  bookmarked question inside the normal session flow). */
export async function getQuestion(id: number): Promise<Question> {
  return api.get<Question>(`/questions/${id}/`);
}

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

export interface StudentProfilePayload {
  program: number;
  first_name?: string;
  last_name?: string;
  university?: string;
}

export async function listFields(): Promise<Field[]> {
  const p = await api.get<Paginated<Field>>("/fields/?page_size=50");
  return p.results;
}

export async function listPrograms(fieldId?: number): Promise<Program[]> {
  const p = await api.get<Paginated<Program>>(
    `/programs/?page_size=100${fieldId ? `&field=${fieldId}` : ""}`
  );
  return p.results;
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

export async function setPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await api.post("/auth/users/set_password/", {
    current_password: currentPassword,
    new_password: newPassword,
    re_new_password: newPassword,
  });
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
  /** Full URL when a photo is stored, else null */
  avatar: string | null;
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

export async function getMyProfile(): Promise<StudentProfile | null> {
  try {
    return await api.get<StudentProfile>("/student-profiles/me/");
  } catch {
    return null;
  }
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

/** Random published draw scoped to the caller's program (server-side). */
export async function practiceQuestions(opts: {
  count?: number;
  subject?: number;
  chapter?: number;
}): Promise<Question[]> {
  const params = new URLSearchParams({ count: String(opts.count ?? 10) });
  if (opts.subject) params.set("subject", String(opts.subject));
  if (opts.chapter) params.set("chapter", String(opts.chapter));
  return api.get<Question[]>(`/questions/practice/?${params}`);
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
