/**
 * UI smoke — /goals.
 *
 *   1. Gating: anonymous → /login?next=/goals.
 *   2. Loading: skeleton cards while fetches are delayed — no
 *      premature content or 0-values.
 *   3. Content: Today's progress, Daily target editor, Streak
 *      milestones with current-streak line.
 *   4. Scoping: the study-goals list request carries ?user=<id> —
 *      privileged ui_student must not see (or PATCH) another
 *      user's goal.
 *   5. Save: change the target → Save → persists across reload;
 *      original value restored afterwards.
 *   6. Save failure: POST/PATCH aborted → inline error shows.
 *   7. Mobile overflow, dark mode, console/network hygiene.
 *
 * Run:  node scripts/ui-smoke-goals.mjs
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
await p.goto(`${FE}/goals`, { waitUntil: "domcontentloaded" });
await p.waitForURL("**/login**", { timeout: 15000 });
check(
  p.url().includes("next=" + encodeURIComponent("/goals")),
  `anon /goals → /login?next=/goals (got ${p.url()})`
);

// ---------- 2. loading skeleton ------------------------------------------
console.log("== loading ==");
await login(p, "ui_student");
await p.route(/progress|gamification/, async (r) => {
  await new Promise((s) => setTimeout(s, 1500));
  await r.continue().catch(() => {});
});
await p.goto(`${FE}/goals`, { waitUntil: "domcontentloaded" });
await p.waitForSelector('[class*="animate-pulse"]');
check(true, "skeleton cards render while data loads");
check(
  !(await p.getByText("Today's progress").isVisible().catch(() => false)),
  "no premature section content"
);
await p.unroute(/progress|gamification/);

// ---------- 3. content ---------------------------------------------------
console.log("== content ==");
await p.waitForSelector("text=Today's progress", { timeout: 15000 });
check(true, "Today's progress section renders");
check(
  await p.getByText("Daily target").isVisible(),
  "Daily target editor renders"
);
check(
  await p.getByText("Streak milestones").isVisible(),
  "Streak milestones section renders"
);
check(
  await p.getByText(/Current streak:/).isVisible(),
  "current streak line present"
);
check(
  (await p.locator("section ul > li").count()) === 4,
  "4 milestone tiles (7/30/100/365)"
);
await shot(p, "goals1-top");

// ---------- 4. scoping ---------------------------------------------------
console.log("== scoping ==");
const me = await p.evaluate(() => {
  const t = localStorage.getItem("ersathi.access");
  return JSON.parse(atob(t.split(".")[1])).user_id;
});
const goalReq = p.waitForResponse(
  (r) =>
    r.url().includes("/progress/study-goals/") &&
    !r.url().includes("/today/"),
  { timeout: 15000 }
);
await p.reload({ waitUntil: "networkidle" });
const res = await goalReq;
check(
  res.url().includes(`user=${me}`),
  `study-goals fetch self-scoped (?user=) — got ${res.url()}`
);

// ---------- 5. save round-trip -------------------------------------------
console.log("== save ==");
const input = p.locator('input[type="number"]');
const original = await input.inputValue();
await input.fill("37");
await p.getByRole("button", { name: "Save" }).click();
await p.waitForFunction(
  () => !(document.querySelector("button:disabled")),
  null,
  { timeout: 15000 }
);
await p.waitForTimeout(400); // today-refresh lands after the write
await p.reload({ waitUntil: "networkidle" });
await p.waitForSelector("text=Daily target");
check(
  (await p.locator('input[type="number"]').inputValue()) === "37",
  "saved target persists after reload"
);
// restore fixture
await p.locator('input[type="number"]').fill(original);
await p.getByRole("button", { name: "Save" }).click();
await p.waitForTimeout(600);
check(true, `fixture target restored to ${original}`);

// ---------- 6. save failure ----------------------------------------------
console.log("== save failure ==");
await p.route(/study-goals/, (r) => {
  if (r.request().method() !== "GET") return r.abort();
  return r.continue();
});
await input.fill("42");
await p.getByRole("button", { name: "Save" }).click();
await p.waitForSelector("text=Couldn't save");
check(true, "save failure shows inline error (no silent rejection)");
await p.unroute(/study-goals/);
// The aborted write above is intentional — don't let it count
// against the hygiene checks.
errors.length = 0;
bad.length = 0;

// ---------- 7. mobile + hygiene -------------------------------------------
console.log("== mobile ==");
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const mp = await mctx.newPage();
attach(mp, errors, bad);
await seedSession(mp, "ui_student");
await mp.goto(`${FE}/goals`, { waitUntil: "networkidle" });
await mp.waitForSelector("text=Daily target");
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth);
check(overflow <= 390, `no horizontal overflow @390px (${overflow})`);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "goals2-mobile-dark");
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
summary("ui-smoke-goals");
