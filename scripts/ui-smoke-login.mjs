/**
 * UI smoke — /login.
 *
 *   1. Render: brand, form fields, links, theme toggle — clean console
 *      and network.
 *   2. Validation: empty submit is blocked natively; wrong credentials
 *      show "Invalid username or password."; an unreachable backend
 *      shows the offline copy instead of a crash.
 *   3. Deep link: an unauthenticated visit to a protected page is
 *      bounced to /login?next=<path>, and signing in returns the user
 *      to that page — never to an external URL (?next= is sanitised).
 *   4. Signed-in revisit: /login renders the form again (account
 *      switching) without errors.
 *   5. Mobile: no horizontal overflow at 390px; dark mode applies.
 *
 * Run:  node scripts/ui-smoke-login.mjs
 * Needs: next dev on :3000, backend on :8000, user ui_student/Test1234!.
 */
import { chromium } from "playwright";
import { FE, check, shot, summary, login, attach } from "./_harness.mjs";

const browser = await chromium.launch();

const signIn = async (p, username = "ui_student", password = "Test1234!") => {
  await p.getByPlaceholder("your username").fill(username);
  await p.getByPlaceholder("••••••••").fill(password);
  await p.getByRole("button", { name: "Sign in" }).click();
};

// ---------- 1. render ------------------------------------------------
console.log("== render ==");
const errors = [];
const bad = [];
const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);
await p.goto(`${FE}/login`, { waitUntil: "networkidle" });
await shot(p, "l1-render");
check(await p.getByText("Welcome back").isVisible(), "heading 'Welcome back'");
check(
  await p.getByPlaceholder("your username").isVisible(),
  "username field"
);
check(await p.getByPlaceholder("••••••••").isVisible(), "password field");
check(await p.getByRole("button", { name: "Sign in" }).isVisible(), "Sign in button");
check(await p.getByText("Forgot password?").isVisible(), "forgot-password link");
check(await p.getByText("Create one").isVisible(), "register link");
await p.getByText("Forgot password?").click();
await p.waitForURL("**/forgot-password");
check(true, "forgot link → /forgot-password");
await p.goto(`${FE}/login`, { waitUntil: "networkidle" });
await p.getByText("Create one").click();
await p.waitForURL("**/register");
check(true, "register link → /register");
await p.goto(`${FE}/login`, { waitUntil: "networkidle" });
check(errors.length === 0, `render console clean${errors.length ? " — " + errors.join(" | ") : ""}`);
check(bad.length === 0, `render no failed/4xx${bad.length ? " — " + bad.join(" | ") : ""}`);

// ---------- 2. validation --------------------------------------------
console.log("== validation ==");
await p.getByRole("button", { name: "Sign in" }).click();
await p.waitForTimeout(400);
check(p.url().includes("/login"), "empty submit stays on /login (native required)");
check(
  !(await p.locator("text=Invalid username or password").isVisible().catch(() => false)),
  "empty submit shows no error banner"
);
await signIn(p, "ui_student", "WrongPass999!");
await p.waitForSelector("text=Invalid username or password.");
check(p.url().includes("/login"), "bad creds stay on /login");
check(true, "bad creds → 'Invalid username or password.'");
await shot(p, "l2-invalid");

// backend unreachable → offline copy, not a crash
await p.route("**/auth/jwt/create/", (r) => r.abort());
await signIn(p);
await p.waitForSelector("text=Could not reach the server");
check(true, "offline → 'Could not reach the server…'");
await p.unroute("**/auth/jwt/create/");
await shot(p, "l3-offline");
// The 401 (bad creds) and ERR_FAILED (offline) above are intentional —
// reset collectors so the final checks stay zero-tolerance.
errors.length = 0;
bad.length = 0;

// ---------- 3. deep link ---------------------------------------------
console.log("== deep link ==");
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
attach(p2, errors, bad);
await p2.goto(`${FE}/bookmarks`, { waitUntil: "domcontentloaded" });
await p2.waitForURL("**/login**", { timeout: 15000 });
check(
  p2.url().includes("next=" + encodeURIComponent("/bookmarks")),
  `protected deep-link → /login?next=… (got ${p2.url()})`
);
await signIn(p2);
await p2.waitForURL("**/bookmarks**", { timeout: 15000 });
check(p2.url().includes("/bookmarks"), "post-login returns to /bookmarks");

// ?next= must never become an open redirect
const ctx3 = await browser.newContext();
const p3 = await ctx3.newPage();
attach(p3, errors, bad);
await p3.goto(`${FE}/login?next=${encodeURIComponent("https://evil.example/x")}`, {
  waitUntil: "networkidle", // hydration must settle or fill() races it
});
await signIn(p3);
await p3.waitForFunction(() => location.pathname !== "/login", null, {
  timeout: 15000,
});
check(
  p3.url() === `${FE}/`,
  `external ?next= ignored → lands on / (got ${p3.url()})`
);
await ctx3.close();
await ctx2.close();

// ---------- 4. signed-in revisit --------------------------------------
console.log("== authed revisit ==");
await login(p, "ui_student"); // fresh sign-in lands on /
await p.goto(`${FE}/login`, { waitUntil: "networkidle" });
check(
  await p.getByText("Welcome back").isVisible(),
  "signed-in user can still see /login (account switching)"
);

// ---------- 5. mobile + dark ------------------------------------------
console.log("== mobile ==");
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mp = await mctx.newPage();
attach(mp, errors, bad);
await mp.goto(`${FE}/login`, { waitUntil: "networkidle" });
const overflow = await mp.evaluate(
  () => document.documentElement.scrollWidth
);
check(overflow <= 390, `no horizontal overflow @390px (scrollWidth=${overflow})`);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "l4-mobile-dark");
await mctx.close();

check(errors.length === 0, `console clean overall${errors.length ? " — " + errors.join(" | ") : ""}`);
const unexpected = bad.filter((b) => !b.startsWith("401"));
check(unexpected.length === 0, `no unexpected failed/4xx${unexpected.length ? " — " + unexpected.join(" | ") : ""}`);
await browser.close();
summary("ui-smoke-login");
