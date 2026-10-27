/**
 * ?next= redirect-target sanitizer — shared by the login and register
 * flows. Only internal paths survive: absolute URLs, protocol-relative
 * "//…", and /login itself fall through to null so callers default to
 * "/" — an open redirect or a fake "login failed" loop is impossible.
 */
export function safeNextPath(next: string | null): string | null {
  if (
    next &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/login")
  ) {
    return next;
  }
  return null;
}

/** Sanitized post-auth destination — reads the current URL's ?next=
 *  client-side (call from handlers/effects, never during render) and
 *  defaults to "/". Shared by login, register, and onboarding.
 *  Never returns the page we're on: a self-redirect is meaningless and
 *  can hang guarded pages whose redirect effect runs only once. */
export function nextTarget(): string {
  const next = safeNextPath(
    new URLSearchParams(window.location.search).get("next")
  );
  if (next && next.split("?")[0] === window.location.pathname) return "/";
  return next ?? "/";
}
