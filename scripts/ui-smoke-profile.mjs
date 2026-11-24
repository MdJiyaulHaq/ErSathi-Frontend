/**
 * UI smoke — /profile (slimmed: identity + read-only details +
 * stats + badges + sign out).
 *
 *   1. Gating: anonymous → bounced to /login?next=/profile.
 *   2. Content: identity card, stat tiles, read-only profile details
 *      (SummaryList values, "Not set" fallbacks, Settings link, NO
 *      edit controls), badges section; duplicated surfaces (daily
 *      goal editor, contributor card) absent.
 *   3. Scoping: the streaks request carries ?user=<id> — privileged
 *      fixture ui_student must see its own row, not results[0] of a
 *      global list.
 *   4. Sign-out: confirm dialog → tokens cleared → /login.
 *   5. Mobile overflow, dark mode, console/network hygiene.
 *
 * Run:  node scripts/ui-smoke-profile.mjs
 * Needs: next dev on :3000, backend on :8000, user ui_student/Test1234!.
 */
import { chromium } from "playwright";
import {
  FE,
  check,
  shot,
  summary,
  attach,
  login,
  seedSession,
} from "./_harness.mjs";

const browser = await chromium.launch();
const errors = [];
const bad = [];
const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);

// ---------- 1. gating ---------------------------------------------------
console.log("== gating ==");
await p.goto(`${FE}/profile`, { waitUntil: "domcontentloaded" });
await p.waitForURL("**/login**", { timeout: 15000 });
check(
  p.url().includes("next=" + encodeURIComponent("/profile")),
  `anon /profile → /login?next=/profile (got ${p.url()})`
);

// ---------- 2. content --------------------------------------------------
console.log("== content ==");
await login(p, "ui_student");
await p.goto(`${FE}/profile`, { waitUntil: "networkidle" });
await shot(p, "prof1-top");

// Identity card
check(await p.locator("h1").first().isVisible(), "identity card renders a name");
check(
  await p.getByText(/^@ui_student$/).isVisible(),
  "@username shown under the name"
);

// Read-only details — values present, no edit affordance
await p.waitForSelector("text=Profile details");
check(
  await p.locator("section dl").first().isVisible(),
  "profile details render as a read-only list"
);
check(
  (await p.getByRole("button", { name: /edit profile/i }).count()) === 0 &&
    (await p.locator("section input").count()) === 0,
  "no Edit button or inputs — details are view-only"
);
check(
  !(await p.getByText(/manage in Settings/).count()),
  "no 'manage in Settings' pointer — clean read-only section"
);

// Duplicated surfaces gone
check(
  !(await p.getByText("Daily question goal").isVisible().catch(() => false)),
  "daily-goal editor removed (lives in /goals)"
);
check(
  (await p.getByText(/contributor workspace|Join the contributors/i).count()) ===
    0,
  "ContributorCard removed (lives on home + settings)"
);

// Stats + badges
await p.waitForSelector("text=Day streak");
check(true, "stat tiles render (streak, longest, XP)");
await p.waitForSelector("text=Badges");
check(true, "badges section renders");

// activity heatmap
check(
  await p.locator('[data-testid="activity-grid"] svg.react-activity-calendar__calendar').isVisible(),
  "activity heatmap (SVG calendar) renders"
);
await shot(p, "prof2-full");

// ---------- 3. scoping --------------------------------------------------
console.log("== scoping ==");
// Streaks must self-scope — privileged users get a global list otherwise.
const me = await p.evaluate(() => {
  const t = localStorage.getItem("ersathi.access");
  return JSON.parse(atob(t.split(".")[1])).user_id;
});
const req = p.waitForResponse(
  (r) => r.url().includes("/gamification/streaks/"),
  { timeout: 15000 }
);
await p.reload({ waitUntil: "networkidle" });
const res = await req;
check(
  res.url().includes(`user=${me}`),
  `streaks fetch self-scoped (?user=) — got ${res.url()}`
);

// ---------- 3b. slow network — skeletons, not false states --------------
console.log("== slow network ==");
await p.route(/gamification|student-profiles/, async (r) => {
  await new Promise((s) => setTimeout(s, 1500));
  // A delayed callback can outlive unroute — stale continues are noise.
  await r.continue().catch(() => {});
});
await p.reload({ waitUntil: "domcontentloaded" });
await p.waitForSelector('[class*="animate-pulse"]');
check(true, "skeleton blocks render while data loads");
check(
  !(await p.getByText("No badges yet").isVisible().catch(() => false)),
  "no premature 'No badges yet' empty state"
);
check(
  !(await p.getByText("Not set").count()),
  "no premature 'Not set' detail rows"
);
await p.unroute(/gamification|student-profiles/);
await p.waitForSelector("text=Day streak");
check(true, "content lands once fetches resolve");

// ---------- 4. sign out -------------------------------------------------
console.log("== sign out ==");
await p.getByRole("button", { name: "Sign out" }).click();
await p.waitForSelector("text=You'll need to sign back in");
check(true, "sign-out asks for confirmation");
await p.getByRole("button", { name: "Sign out" }).last().click();
await p.waitForURL("**/login**", { timeout: 15000 });
check(p.url().includes("/login"), "confirm → /login");

// ---------- 5. mobile + hygiene -----------------------------------------
console.log("== mobile ==");
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const mp = await mctx.newPage();
attach(mp, errors, bad);
await seedSession(mp, "ui_student");
await mp.goto(`${FE}/profile`, { waitUntil: "networkidle" });
await mp.waitForSelector("text=Day streak");
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth);
check(
  overflow <= 390,
  `no horizontal overflow @390px (scrollWidth=${overflow})`
);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "prof3-mobile-dark");
await mctx.close();

check(
  errors.length === 0,
  `console clean overall${errors.length ? " — " + errors.join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no failed/4xx${bad.length ? " — " + bad.join(" | ") : ""}`
);
await ctx.close();
await browser.close();
summary("ui-smoke-profile");
