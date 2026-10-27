/**
 * UI smoke — /onboarding (standalone ProgramPicker funnel).
 *
 *   Fixtures: fresh needs_onboarding users created via the register API
 *   — they have no StudentProfile, so every gate sees needs_onboarding.
 *   1. Gating: anonymous → bounced to /login?next=/onboarding; an
 *      onboarded user → pushed back to /.
 *   2. Flow: seeded session renders the picker; "Not now — sign out"
 *      leaves for /login; picking field+program lands on /.
 *   3. Deep link: a needs_onboarding user bounced from /goals signs in,
 *      is forced through onboarding, and still ends on /goals.
 *   4. Mobile overflow, dark mode, console/network hygiene.
 *
 * Run:  node scripts/ui-smoke-onboarding.mjs
 * Needs: next dev on :3000, backend on :8000, user ui_student/Test1234!.
 */
import { chromium } from "playwright";
import {
  FE,
  BE,
  check,
  shot,
  summary,
  attach,
  seedSession,
} from "./_harness.mjs";

const browser = await chromium.launch();
const errors = [];
const bad = [];

// Fresh account via the register API — always needs_onboarding.
const createUser = async (tag) => {
  const username = `ui_ob_${tag}_${Date.now().toString(36)}`;
  const res = await fetch(`${BE}/api/v1/auth/users/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      email: `${username}@ob.dev`,
      password: "Test1234!",
    }),
  });
  if (!res.ok) throw new Error(`createUser ${username}: ${res.status}`);
  return username;
};

const pickProgram = async (p) => {
  await p.locator(".grid-cols-2 button").first().click(); // field tile
  await p.locator('button[aria-haspopup="listbox"]').click();
  await p.locator('[role="option"] button').first().click();
  await p.getByRole("button", { name: "Start learning" }).click();
};

const userA = await createUser("a");
const userB = await createUser("b");
console.log(`  fixtures — ${userA}, ${userB} (needs_onboarding)`);

// ---------- 1. gating ---------------------------------------------------
console.log("== gating ==");
const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);

await p.goto(`${FE}/onboarding`, { waitUntil: "domcontentloaded" });
await p.waitForURL("**/login**", { timeout: 15000 });
check(
  p.url().includes("next=" + encodeURIComponent("/onboarding")),
  `anon /onboarding → /login?next=/onboarding (got ${p.url()})`
);

await seedSession(p, "ui_student");
await p.goto(`${FE}/onboarding`, { waitUntil: "networkidle" });
await p.waitForURL(`${FE}/`, { timeout: 15000 });
check(p.url() === `${FE}/`, "onboarded user /onboarding → pushed to /");

// Self-referential next must resolve to / — a self-redirect would hang
// the guard (its effect runs once) and stick on the spinner.
await p.goto(`${FE}/onboarding?next=${encodeURIComponent("/onboarding")}`, {
  waitUntil: "domcontentloaded",
});
await p.waitForURL(`${FE}/`, { timeout: 15000 });
check(p.url() === `${FE}/`, "?next=/onboarding (self) → /, no spinner loop");

// ---------- 2. needs_onboarding flow ------------------------------------
console.log("== flow ==");
await seedSession(p, userA);
await p.goto(`${FE}/onboarding`, { waitUntil: "networkidle" });
await p.waitForSelector("text=One more thing");
check(true, "needs_onboarding → picker renders");
await shot(p, "ob1-picker");
check(
  await p.getByRole("button", { name: "Start learning" }).isDisabled(),
  "'Start learning' disabled until program picked"
);
await p.waitForSelector(".grid-cols-2 button");
check(true, "field tiles loaded");
await p.getByText("Not now — sign out").click();
await p.waitForURL("**/login**", { timeout: 15000 });
check(p.url().includes("/login"), "'Not now — sign out' → /login");

await p.goto(`${FE}/onboarding`, { waitUntil: "networkidle" });
await p.waitForSelector("text=One more thing");
await pickProgram(p);
await p.waitForURL(`${FE}/`, { timeout: 20000 });
check(p.url() === `${FE}/`, "pick program → lands on /");
await shot(p, "ob2-done");

// ---------- 3. deep link ------------------------------------------------
console.log("== deep link ==");
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
p2.setDefaultTimeout(20000);
attach(p2, errors, bad);
await p2.goto(`${FE}/goals`, { waitUntil: "domcontentloaded" });
await p2.waitForURL("**/login**", { timeout: 15000 });
check(
  p2.url().includes("next=" + encodeURIComponent("/goals")),
  `anon /goals → /login?next=/goals (got ${p2.url()})`
);
await p2.getByPlaceholder("your username").fill(userB);
await p2.getByPlaceholder("••••••••").fill("Test1234!");
await p2.getByRole("button", { name: "Sign in" }).click();
// needs_onboarding forces the funnel — but the target must survive.
await p2.waitForURL("**/onboarding**", { timeout: 15000 });
check(
  p2.url().includes("next=" + encodeURIComponent("/goals")),
  `gate → /onboarding?next=/goals (got ${p2.url()})`
);
await p2.waitForSelector("text=One more thing");
await pickProgram(p2);
await p2.waitForURL("**/goals**", { timeout: 20000 });
check(p2.url().includes("/goals"), "post-onboarding honors ?next= → /goals");
await ctx2.close();

// ---------- 4. mobile + hygiene ------------------------------------------
console.log("== mobile ==");
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mp = await mctx.newPage();
attach(mp, errors, bad);
const userC = await createUser("c");
await seedSession(mp, userC);
await mp.goto(`${FE}/onboarding`, { waitUntil: "networkidle" });
await mp.waitForSelector("text=One more thing");
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth);
check(overflow <= 390, `no horizontal overflow @390px (scrollWidth=${overflow})`);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "ob3-mobile-dark");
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
summary("ui-smoke-onboarding");
