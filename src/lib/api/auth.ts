/**
 * ErSathi DRF API client — auth.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api, setTokens, clearTokens } from "./client";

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

/** Change password (djoser set_password — current pw required). */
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
