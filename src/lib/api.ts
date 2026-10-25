/**
 * Thin client for the ErSathi DRF API (JWT auth via djoser).
 *
 * Tokens live in localStorage for development convenience — swap to
 * httpOnly cookies before production. Refresh-on-401 retries once.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** Admin link via the JWT→session bridge — the access token is
 *  consumed once into an admin session cookie, so Contribute lands
 *  inside /admin/ already logged in. The whole session-vs-JWT seam
 *  lives in this one function. */
export function adminUrl(path = "/admin/"): string {
  const token = getAccessToken();
  const next = encodeURIComponent(path);
  return `${API_URL}/api/v1/auth/admin-bridge/?next=${next}&token=${token ?? ""}`;
}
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

/** Ask for a password-reset email. Always resolves — the API
 *  answers 204 for unknown addresses too, so the response never
 *  reveals whether the email is registered. */
export async function requestPasswordReset(email: string): Promise<void> {
  await api.post(
    "/auth/users/reset_password/",
    { email },
    { anonymous: true }
  );
}

/** Complete a reset with the uid/token pair from the emailed link.
 *  400 = link expired/invalid/already used. */
export async function resetPasswordConfirm(
  uid: string,
  token: string,
  password: string
): Promise<void> {
  await api.post(
    "/auth/users/reset_password_confirm/",
    { uid, token, new_password: password, re_new_password: password },
    { anonymous: true }
  );
}

/* ---- social auth (Google OAuth2) ---- */

/** Step 1 — get Google's authorization URL from the backend.
 *  credentials:"include" matters: djoser.social stores the OAuth
 *  state nonce in the session; step 2 must send the cookie back. */
export async function getGoogleAuthUrl(): Promise<string> {
  const redirectUri = `${window.location.origin}/auth/callback`;
  const data = await api.get<{ authorization_url: string }>(
    `/auth/o/google-oauth2/?redirect_uri=${encodeURIComponent(redirectUri)}`,
    { anonymous: true, credentials: "include" }
  );
  return data.authorization_url;
}

/** Step 2 — exchange the callback's code+state for JWT tokens.
 *  Djoser reads both from request.GET (ProviderAuthSerializer has no
 *  writable fields), so they ride the query string; the empty {} body
 *  just keeps DRF's JSON parser happy. New users are created on the
 *  fly — needs_onboarding then routes them through the program picker. */
export async function googleAuthCallback(
  code: string,
  state: string
): Promise<AuthTokens> {
  const tokens = await api.post<AuthTokens>(
    `/auth/o/google-oauth2/?state=${encodeURIComponent(
      state
    )}&code=${encodeURIComponent(code)}`,
    {},
    { anonymous: true, credentials: "include" }
  );
  setTokens(tokens.access, tokens.refresh);
  return tokens;
}

export interface CurrentUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  /** True when the account has no StudentProfile — must pick a program. */
  needs_onboarding: boolean;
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
  /** Review-queue context — serialized for every reader. */
  chapter_number?: number;
  chapter_title?: string;
  topic: number | null;
  text: string;
  explanation: string;
  marks: number;
  difficulty: string;
  status: string;
  created_by_username?: string;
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

export interface QuestionReview {
  id: number;
  question: number;
  step: number;
  reviewer: number;
  reviewer_username: string;
  decision: "approved" | "rejected";
  comment: string;
  created_at: string;
}

/** GET /questions/ — privileged bank list; `status=in_review` is the CM queue. */
export async function listQuestions(opts: {
  status?: string;
  ordering?: string;
  pageSize?: number;
}): Promise<Paginated<Question>> {
  const params = new URLSearchParams({
    page_size: String(opts.pageSize ?? 50),
  });
  if (opts.status) params.set("status", opts.status);
  if (opts.ordering) params.set("ordering", opts.ordering);
  return api.get<Paginated<Question>>(`/questions/?${params}`);
}

/** POST /questions/{id}/reviews/ — record the gate decision. CM-only;
 *  the model enforces the daily cap, author≠reviewer, and
 *  comment-required-on-reject. */
export function reviewQuestion(
  id: number,
  payload: { decision: "approved" | "rejected"; comment?: string }
): Promise<QuestionReview> {
  return api.post<QuestionReview>(`/questions/${id}/reviews/`, payload);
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

/* ============================= ASSESSMENTS ============================= */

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

export async function listExams(page = 1): Promise<Paginated<Exam>> {
  return api.get<Paginated<Exam>>(`/assessments/exams/?page_size=12&page=${page}`);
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

/* =========================== STUDY MATERIALS =========================== */

export type MaterialType =
  | "NOTE"
  | "SYLLABUS"
  | "VIDEO"
  | "PAST_PAPER"
  | "PRACTICE_SET";

export interface StudyMaterial {
  id: number;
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

/* ===========================
   Contributor program
   =========================== */

export type RoleTarget = "contributor" | "content_manager";
export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface RoleApplication {
  id: string;
  target_role: RoleTarget;
  motivation: string;
  status: ApplicationStatus;
  decision_note: string;
  decided_by_name: string;
  decided_at: string | null;
  created_at: string;
}

/** GET /role-applications/me/ — role + daily-usage summary driving the
 *  settings "Contributor program" card. */
export interface ContributorProgramStatus {
  applications: RoleApplication[];
  is_contributor: boolean;
  is_verified_contributor: boolean;
  is_content_manager: boolean;
  /** Wider than the CM group — admins/superusers can decide too. */
  can_review: boolean;
  contributions_today: number;
  /** null = unlimited (staff); 0 = cannot contribute */
  contribution_cap: number | null;
  reviews_today: number;
  review_cap: number | null;
  /** Identity fields the role gate requires — server echoes human labels. */
  profile: { complete: boolean; missing: string[] };
}

export function getContributorStatus(): Promise<ContributorProgramStatus> {
  return api.get("/role-applications/me/");
}

export function applyForRole(payload: {
  target_role: RoleTarget;
  motivation?: string;
}): Promise<RoleApplication> {
  return api.post("/role-applications/", payload);
}
