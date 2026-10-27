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
