/**
 * ui-smoke-auth — authentication + registration:
 * bad-login inline error, logout, protected-route redirect, re-login,
 * and the register → onboarding 2-step flow.
 * Requires backend (8000), frontend (3000), and the seeded ui_* users.
 */
import { chromium } from "playwright";
import { FE, check, shot, summary } from "./_harness.mjs";

const browser = await chromium.launch();

// ---------- 8. Auth: bad login, logout, redirect, re-login ----------
console.log("== auth ==");
const authCtx = await browser.newContext();
const ap = await authCtx.newPage();
ap.setDefaultTimeout(20000);

// bad credentials → inline error
await ap.goto(`${FE}/login`, { waitUntil: "networkidle" });
await ap.getByPlaceholder("your username").fill("ui_student");
await ap.getByPlaceholder("••••••••").fill("wrong-password");
await ap.getByRole("button", { name: "Sign in" }).click();
await ap.waitForTimeout(1500);
check(
  await ap.locator("p.text-danger").isVisible(),
  "wrong password → inline error shown"
);
await shot(ap, "7-login-error.png");

// good credentials → lands off /login
await ap.getByPlaceholder("••••••••").fill("Test1234!");
await ap.getByRole("button", { name: "Sign in" }).click();
await ap.waitForURL((u) => !u.pathname.includes("/login"), {
  timeout: 20000,
});
check(!ap.url().includes("/login"), "correct credentials → signed in");

// sign out via profile → confirm dialog → /login + tokens wiped
await ap.goto(`${FE}/profile`, { waitUntil: "networkidle" });
await ap
  .getByRole("button", { name: "Sign out" })
  .first() // card button (dialog confirm shares the label)
  .click();
await ap
  .getByRole("dialog")
  .getByRole("button", { name: "Sign out" })
  .click();
await ap.waitForURL("**/login**", { timeout: 20000 });
const access = await ap.evaluate(() =>
  localStorage.getItem("ersathi.access")
);
check(
  ap.url().includes("/login") && access === null,
  "sign out → /login + tokens cleared"
);
await shot(ap, "8-logged-out.png");

// protected route while logged out → bounced to /login
await ap.goto(`${FE}/settings`, { waitUntil: "networkidle" });
await ap.waitForURL("**/login**", { timeout: 20000 });
check(ap.url().includes("/login"), "/settings gated → /login");

// log back in → works again
await ap.getByPlaceholder("your username").fill("ui_student");
await ap.getByPlaceholder("••••••••").fill("Test1234!");
await ap.getByRole("button", { name: "Sign in" }).click();
await ap.waitForURL((u) => !u.pathname.includes("/login"), {
  timeout: 20000,
});
check(!ap.url().includes("/login"), "re-login works");
await authCtx.close();

// ---------- 9. Register form: validation + 2-step flow ----------
console.log("== register ==");
const regCtx = await browser.newContext();
const rp = await regCtx.newPage();
rp.setDefaultTimeout(20000);
// Wait for React hydration — a pre-hydration click submits the form
// natively (GET reload) and silently clears everything. React
// attaches __reactFiber*/__reactProps* keys to DOM nodes once bound.
const hydrated = () =>
  rp.waitForFunction(() => {
    const el = document.querySelector("form");
    return el && Object.keys(el).some((k) => k.startsWith("__react"));
  });
// Unique per run — a fixed name works once, then every re-run hits
// "username already taken" and never reaches the onboarding step.
const regUser = `ui_reg_${Date.now().toString(36)}`;
await rp.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated();

await rp.getByPlaceholder("pick a username").fill(regUser);
await rp.getByPlaceholder("you@example.com").fill("uir@reg.dev");
await rp.getByPlaceholder("at least 8 characters").fill("Test1234!");
await rp.getByPlaceholder("repeat it").fill("Different1!");
await rp.getByRole("button", { name: "Create account" }).click();
await rp.waitForTimeout(800);
check(
  await rp.getByText("Passwords don't match.").isVisible(),
  "mismatched passwords → inline error"
);
// Fresh page for a deterministic short-password case.
await rp.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated();
await rp.getByPlaceholder("pick a username").fill("shorty_pw");
await rp.getByPlaceholder("you@example.com").fill(`${regUser}@reg.dev`);
// pressSequentially fires real key events — fill() can race the
// controlled IconInput and leave stale state (native `required`
// then blocks the submit with zero visible error).
await rp
  .getByPlaceholder("at least 8 characters")
  .pressSequentially("abc");
await rp.getByPlaceholder("repeat it").pressSequentially("abc");
// minLength={8} on the field → native validity blocks the submit
// before React's error logic — assert the constraint + no POST.
check(
  await rp
    .getByPlaceholder("at least 8 characters")
    .evaluate((el) => !el.checkValidity()),
  "short password → minLength constraint enforced"
);
let regPosted = false;
rp.on("request", (r) => {
  if (r.method() === "POST") regPosted = true;
});
await rp.getByRole("button", { name: "Create account" }).click();
await rp.waitForTimeout(800);
check(
  !regPosted && (await rp.getByText("Create your account").isVisible()),
  "short password → submit blocked, stays on step 1"
);
// same hydrated page — error left us on step 1
await rp.getByPlaceholder("pick a username").fill("ui_student");
await rp.getByPlaceholder("at least 8 characters").fill("Test1234!");
await rp.getByPlaceholder("repeat it").fill("Test1234!");
await rp.getByRole("button", { name: "Create account" }).click();
await rp.waitForTimeout(1500);
check(
  await rp.locator("p.text-danger").isVisible(),
  "duplicate username → server error shown"
);
// valid → auto-login → step 2 onboarding
await rp.getByPlaceholder("pick a username").fill(regUser);
await rp.getByRole("button", { name: "Create account" }).click();
await rp.waitForTimeout(2500);
check(
  await rp.getByText("What are you preparing for?").isVisible(),
  "step 2 onboarding renders"
);
await shot(rp, "9-register-step2.png");
await rp.locator(".grid-cols-2 button").first().click();
check(
  await rp
    .getByRole("button", { name: "Start learning" })
    .isDisabled(),
  "'Start learning' disabled until program picked"
);
// Onboarding is mandatory — no skip. Pick a program, then start.
await rp.locator('button[aria-haspopup="listbox"]').click();
await rp.locator('[role="option"] button').first().click();
await rp.getByRole("button", { name: "Start learning" }).click();
await rp.waitForURL(`${FE}/`, { timeout: 20000 });
check(rp.url() === `${FE}/`, "complete onboarding → home");
await regCtx.close();

await browser.close();
summary();
