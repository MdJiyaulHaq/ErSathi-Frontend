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

/** First human-readable message out of a DRF error body.
 *  DRF returns `{field: [msgs]}` / `{detail: msg}` shapes — pull the
 *  first string and let the caller pick the fallback. */
export function firstError(
  body: unknown,
  fallback = "Something went wrong."
): string {
  if (body && typeof body === "object") {
    for (const v of Object.values(body)) {
      const m = Array.isArray(v) ? v[0] : v;
      if (typeof m === "string") return m;
    }
  }
  return fallback;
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
