/**
 * Shared smoke-test harness — frontend/backend URLs, the shell()
 * bridge into the Django container, the check() counter,
 * best-effort screenshots, and a form-driven login for the fixed
 * dev users.
 *
 * Imported by scripts/ui-smoke-*.mjs — not run directly.
 */
import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

export const FE = "http://localhost:3000";
export const BE = "http://localhost:8000";
export const SHOTS = "/tmp/ui-smoke";
mkdirSync(SHOTS, { recursive: true });

/** Run `py` inside the backend container's manage.py shell.
 *  The project auto-imports models and prints an "objects
 *  imported automatically" banner to stdout — strip it so
 *  callers can parse real output. Python strings inside must
 *  be single-quoted — the -c argument is double-quoted. */
export const shell = (py) =>
  execSync(
    `docker compose -f ../ErSathi-Backend/docker-compose.yml exec -T web python manage.py shell -c "${py}"`,
    { encoding: "utf8" }
  )
    .split("\n")
    .filter((l) => !l.includes("imported automatically"))
    .join("\n");

let passed = 0;
export const check = (ok, label) => {
  console.log(`  ${ok ? "✓" : "✗ FAIL"} ${label}`);
  if (!ok) process.exitCode = 1;
  else passed++;
};

export const summary = () =>
  console.log(
    `\n${passed} checks passed${process.exitCode ? " — FAILURES above" : ""}`
  );

/** Screenshot, best-effort — webfont loading can hang the capture;
 *  a missing shot must never fail the run. */
export const shot = (p, name) =>
  p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 4000 }).catch(() => {});

/** Sign in WITHOUT the login UI — seeds a fresh JWT into localStorage
 *  before the app loads. For fixture users whose states the login
 *  helper can't reach (e.g. needs_onboarding accounts). */
export const seedSession = async (page, username, password = "Test1234!") => {
  const res = await fetch(`${BE}/api/v1/auth/jwt/create/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const { access, refresh } = await res.json();
  await page.addInitScript(([a, r]) => {
    localStorage.setItem("ersathi.access", a);
    localStorage.setItem("ersathi.refresh", r);
  }, [access, refresh]);
};

/** React hydration gate — a pre-hydration fill or click can lose to
 *  React wiping DOM state (native form GET submit, cleared inputs).
 *  React attaches keys starting with "__react" to bound DOM nodes. */
export const hydrated = (p, selector = "form") =>
  p.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return el && Object.keys(el).some((k) => k.startsWith("__react"));
  }, selector);

/** Sign in through the real login form. The dev fixture users all
 *  share one password — safe for local smoke runs only. */
export const login = async (page, username, password = "Test1234!") => {
  await page.goto(`${FE}/login`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("your username").fill(username);
  await page.getByPlaceholder("••••••••").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.includes("/login"), {
    timeout: 20000,
  });
};

/** JWT access token for a dev user via the real auth endpoint —
 *  the backbone of "rendered value vs API truth" checks. */
export const apiLogin = async (username, password = "Test1234!") =>
  (
    await (
      await fetch(`${BE}/api/v1/auth/jwt/create/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      })
    ).json()
  ).access;

/** Authenticated GET → parsed body, or null on any non-2xx —
 *  mirrors the client library's null-on-failure semantics. */
export const apiGet = (access, path) =>
  fetch(`${BE}/api/v1${path}`, {
    headers: { Authorization: `Bearer ${access}` },
  }).then((r) => (r.ok ? r.json() : null));

/** Attach console/pageerror + network-failure collectors to a page.
 *  errors: console error + uncaught pageerror strings.
 *  bad: ≥400 responses and genuine request failures. Aborted requests
 *  are ignored — navigating away cancels in-flight fetches (RSC
 *  prefetch etc.), which is the browser working as designed. */
export const attach = (page, errors, bad) => {
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on(
    "response",
    (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`)
  );
  page.on("requestfailed", (r) => {
    const reason = r.failure()?.errorText ?? "";
    if (!reason.includes("ERR_ABORTED"))
      bad.push(`failed ${r.url()} (${reason})`);
  });
};
