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
