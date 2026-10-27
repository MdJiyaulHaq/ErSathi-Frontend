/**
 * UI smoke — /register.
 *
 *   1. Render: brand, four fields, create button, sign-in link, theme
 *      toggle — clean console and network.
 *   2. Validation: mismatched passwords (client-side, no POST),
 *      invalid email (native), duplicate email (server 400), weak
 *      password (server 400), unreachable backend — all inline, no
 *      crash.
 *   3. Happy path: unique user registers → auto-login → step-2
 *      ProgramPicker → field + program → lands on /.
 *   4. Signed-in revisit, mobile overflow, dark mode, hygiene.
 *
 * Run:  node scripts/ui-smoke-register.mjs
 * Needs: next dev on :3000, backend on :8000, user ui_student/Test1234!.
 */
import { chromium } from "playwright";
import {
  FE,
  check,
  shot,
  summary,
  login,
  attach,
  apiLogin,
  apiGet,
  hydrated,
} from "./_harness.mjs";

const browser = await chromium.launch();

const fillForm = async (p, u, e, pw, cf) => {
  await p.getByPlaceholder("pick a username").fill(u);
  await p.getByPlaceholder("you@example.com").fill(e);
  await p.getByPlaceholder("at least 8 characters").fill(pw);
  await p.getByPlaceholder("repeat it").fill(cf);
};

// ---------- fixtures --------------------------------------------------
// ui_student's real email — the duplicate-email path needs an address
// the backend already holds.
const access = await apiLogin("ui_student");
const me = await apiGet(access, "/auth/users/me/");
const studentEmail = me.email;
console.log(`  fixture — ui_student email: ${studentEmail}`);

const regUser = `ui_reg_${Date.now().toString(36)}`;
const errors = [];
const bad = [];

// ---------- 1. render --------------------------------------------------
console.log("== render ==");
const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);
await p.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated(p);
await shot(p, "r1-render");
check(
  await p.getByText("Create your account").isVisible(),
  "heading 'Create your account'"
);
for (const [ph, label] of [
  ["pick a username", "username"],
  ["you@example.com", "email"],
  ["at least 8 characters", "password"],
  ["repeat it", "confirm"],
]) {
  check(await p.getByPlaceholder(ph).isVisible(), `${label} field`);
}
check(
  await p.getByRole("button", { name: "Create account" }).isVisible(),
  "Create account button"
);
await p.getByText("Sign in").click();
await p.waitForURL("**/login**");
check(p.url().includes("/login"), "sign-in link → /login");
await p.goBack({ waitUntil: "networkidle" });
await hydrated(p);

// ---------- 2. validation ----------------------------------------------
console.log("== validation ==");
// count API writes — client-side rejections must never reach the wire
let posted = 0;
const onReq = (r) => {
  if (r.method() === "POST" && r.url().includes("/auth/users/")) posted += 1;
};
p.on("request", onReq);
await fillForm(p, regUser, `${regUser}@reg.dev`, "Test1234!", "Different1!");
await p.getByRole("button", { name: "Create account" }).click();
await p.waitForSelector("text=Passwords don't match.");
check(posted === 0, "mismatch → no POST, inline 'Passwords don't match.'");
await shot(p, "r2-mismatch");

await p.getByPlaceholder("you@example.com").fill("not-an-email");
await p.getByPlaceholder("repeat it").fill("Test1234!");
await p.getByRole("button", { name: "Create account" }).click();
await p.waitForTimeout(400);
check(
  await p
    .getByPlaceholder("you@example.com")
    .evaluate((el) => !el.checkValidity()),
  "invalid email → native type=email blocks submit"
);

await fillForm(p, `${regUser}b`, studentEmail, "Test1234!", "Test1234!");
await p.getByRole("button", { name: "Create account" }).click();
await p.waitForSelector("text=/already exists/i");
check(true, "duplicate email → server error shown");
await shot(p, "r3-dup-email");

await fillForm(p, `${regUser}c`, `${regUser}c@reg.dev`, "12345678", "12345678");
await p.getByRole("button", { name: "Create account" }).click();
await p.waitForSelector("text=/common|numeric|too short|too weak/i");
check(true, "weak password → server validator error shown");
await shot(p, "r4-weak-pw");

await p.route("**/api/v1/auth/users/", (r) => r.abort());
await p.getByRole("button", { name: "Create account" }).click();
await p.waitForSelector("text=Could not reach the server");
check(true, "offline → 'Could not reach the server…'");
await p.unroute("**/api/v1/auth/users/");
// Server rejections above are intentional — reset hygiene collectors.
errors.length = 0;
bad.length = 0;

// ---------- 3. happy path ----------------------------------------------
console.log("== happy path ==");
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
p2.setDefaultTimeout(20000);
attach(p2, errors, bad);
await p2.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated(p2);
await fillForm(p2, regUser, `${regUser}@reg.dev`, "Test1234!", "Test1234!");
await p2.getByRole("button", { name: "Create account" }).click();
await p2.waitForSelector("text=What are you preparing for?");
check(true, "register → auto-login → step 2 renders");
await shot(p2, "r5-step2");
check(
  await p2.getByRole("button", { name: "Start learning" }).isDisabled(),
  "'Start learning' disabled until program picked"
);
await p2.locator(".grid-cols-2 button").first().click(); // field tile
await p2.locator('button[aria-haspopup="listbox"]').click();
await p2.locator('[role="option"] button').first().click();
await p2.getByRole("button", { name: "Start learning" }).click();
await p2.waitForURL(`${FE}/`, { timeout: 20000 });
check(p2.url() === `${FE}/`, "complete onboarding → home");
await shot(p2, "r6-home");
await ctx2.close();

// ---------- 4. deep link: login?next → register → target ---------------
console.log("== deep link ==");
const ctx3 = await browser.newContext();
const p3 = await ctx3.newPage();
p3.setDefaultTimeout(20000);
attach(p3, errors, bad);
await p3.goto(
  `${FE}/login?next=${encodeURIComponent("/goals")}`,
  { waitUntil: "networkidle" }
);
await p3.getByText("Create one").click();
await p3.waitForURL("**/register**");
check(
  p3.url().includes("next="),
  `login→register link propagates ?next= (got ${p3.url()})`
);
await hydrated(p3);
const dlUser = `${regUser}dl`;
await fillForm(p3, dlUser, `${dlUser}@reg.dev`, "Test1234!", "Test1234!");
await p3.getByRole("button", { name: "Create account" }).click();
await p3.waitForSelector("text=What are you preparing for?");
await p3.locator(".grid-cols-2 button").first().click();
await p3.locator('button[aria-haspopup="listbox"]').click();
await p3.locator('[role="option"] button').first().click();
await p3.getByRole("button", { name: "Start learning" }).click();
await p3.waitForURL("**/goals**", { timeout: 20000 });
check(p3.url().includes("/goals"), "post-register onboarding honors ?next= → /goals");
await ctx3.close();

// ---------- ProgramPicker: fields fetch failure → visible error -------
console.log("== fields failure ==");
const ctx4 = await browser.newContext();
const p4 = await ctx4.newPage();
p4.setDefaultTimeout(20000);
attach(p4, errors, bad);
await p4.route("**/api/v1/fields/**", (r) => r.abort());
await p4.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated(p4);
const ffUser = `${regUser}ff`;
await fillForm(p4, ffUser, `${ffUser}@reg.dev`, "Test1234!", "Test1234!");
await p4.getByRole("button", { name: "Create account" }).click();
await p4.waitForSelector("text=What are you preparing for?");
await p4.waitForSelector("text=/Could not load fields/i");
check(true, "fields fetch failure → reload hint shown (not silent empty)");
await p4.unroute("**/api/v1/fields/**");
errors.length = 0; // the aborted fetch logs an expected console error
bad.length = 0;
await ctx4.close();

// ---------- 5. signed-in revisit + mobile -------------------------------
console.log("== authed revisit ==");
await login(p, "ui_student");
await p.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated(p);
check(
  await p.getByText("Create your account").isVisible(),
  "signed-in user can still see /register"
);
await ctx.close();

console.log("== mobile ==");
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mp = await mctx.newPage();
attach(mp, errors, bad);
await mp.goto(`${FE}/register`, { waitUntil: "networkidle" });
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth);
check(overflow <= 390, `no horizontal overflow @390px (scrollWidth=${overflow})`);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "r7-mobile-dark");
await mctx.close();

check(
  errors.length === 0,
  `console clean overall${errors.length ? " — " + errors.join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no unexpected failed/4xx+${bad.length ? " — " + bad.join(" | ") : ""}`
);
await browser.close();
summary("ui-smoke-register");
