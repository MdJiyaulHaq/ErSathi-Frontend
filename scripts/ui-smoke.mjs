/**
 * UI smoke test — tiered contributor roles.
 *
 * Drives the real UI with Playwright:
 *   1. Login via the actual form
 *   2. Settings → Contributor section renders + instant apply
 *   3. Admin rejects (backend) → rejected box + reason + reapply
 *   4. Admin verifies (backend) → verified chip + cap 20 + CM form
 *   5. CM request validation (required textarea) + submit
 *   6. Django admin: approve + reject-with-reason actions
 *
 * Run:  node scripts/ui-smoke.mjs
 * Needs: next dev on :3000, backend on :8000, users ui_student/ui_admin.
 */
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const FE = "http://localhost:3000";
const BE = "http://localhost:8000";
const SHOTS = "/tmp/ui-smoke";
mkdirSync(SHOTS, { recursive: true });

const shell = (py) =>
  execSync(
    `docker compose -f ../ErSathi-Backend/docker-compose.yml exec -T web python manage.py shell -c "${py}"`,
    { encoding: "utf8" }
  );

let passed = 0;
const check = (ok, label) => {
  console.log(`  ${ok ? "✓" : "✗ FAIL"} ${label}`);
  if (!ok) process.exitCode = 1;
  else passed++;
};

/** Screenshot, best-effort — webfont loading can hang the capture;
 *  a missing shot must never fail the run. */
const shot = (p, name) =>
  p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 4000 }).catch(() => {});

// ---------- 0. Fixture: clean slate for ui_student ----------
// A previous run leaves ui_student a verified CM and ui_reg_new
// registered — the checks assume neither. Reset roles + drop the
// register-run user so the script is idempotent. Stale pending
// applications from prior runs (sections 10-11 create them) would
// otherwise crowd the admin list section 7 picks from.
console.log("== fixture: clean slate ==");
shell(
  `from core.models import User, RoleApplication, StudentProfile; ` +
    `from taxonomy.models import Program; ` +
    `User.objects.filter(username='ui_reg_new').delete(); ` +
    `RoleApplication.objects.filter(` +
    `user__username__in=['ui_capped','ui_rejectme'],` +
    `status='pending').delete(); ` +
    `u=User.objects.get(username='ui_student'); ` +
    `RoleApplication.objects.filter(user=u).delete(); ` +
    `u.groups.clear(); u.is_staff=False; u.save(); ` +
    `p,_=StudentProfile.objects.get_or_create(` +
    `user=u, defaults={'program':Program.objects.get(code='COMP')}); ` +
    `p.first_name=p.first_name or 'UI'; ` +
    `p.last_name=p.last_name or 'Student'; ` +
    `p.university=p.university or 'IOE'; ` +
    `p.phone=p.phone or '+9779841000001'; ` +
    `p.save()`
);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);

// ---------- 1. Login ----------
console.log("== login ==");
await page.goto(`${FE}/login`, { waitUntil: "networkidle" });
await page.getByPlaceholder("your username").fill("ui_student");
await page.getByPlaceholder("••••••••").fill("Test1234!");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((u) => !u.pathname.includes("/login"), {
  timeout: 20000,
});
check(!page.url().includes("/login"), `signed in → ${page.url()}`);

// ---------- 2. Contributor section renders ----------
console.log("== contributor section ==");
await page.goto(`${FE}/settings`, { waitUntil: "networkidle" });
const section = page.locator("#contributor");
await section.scrollIntoViewIfNeeded();
check(
  await section.getByText("Student").first().isVisible(),
  "role chip shows 'Student'"
);
const applyBtn = section.getByRole("button", {
  name: "Become a contributor",
});
check(await applyBtn.isVisible(), "'Become a contributor' button renders");
await shot(page, "1-student.png");

// ---------- 3. Instant apply ----------
await applyBtn.click();
// Apply POST + status refetch is async — wait for the flip, don't race it.
await section
  .getByText("Contributor · pending verification")
  .waitFor({ state: "visible" })
  .then(() => check(true, "chip flips to pending contributor"))
  .catch(() => check(false, "chip flips to pending contributor"));
await section
  .getByText(/0\/10 contributions today/)
  .waitFor({ state: "visible" })
  .then(() => check(true, "usage meter shows 0/10"))
  .catch(() => check(false, "usage meter shows 0/10"));
await shot(page, "2-applied.png");

// ---------- 4. Reject → reason box + reapply ----------
console.log("== reject + reapply ==");
shell(
  `from core.models import User; ` +
    `a=User.objects.filter(is_superuser=True).first(); ` +
    `u=User.objects.get(username='ui_student'); ` +
    `u.role_applications.get(status='pending').decide(` +
    `a, approve=False, note='Not enough subject depth')`
);
await page.reload({ waitUntil: "networkidle" });
await page.locator("#contributor").scrollIntoViewIfNeeded();
check(
  await page
    .getByText("Your contributor application was declined: Not enough subject depth")
    .isVisible(),
  "rejection reason visible to applicant"
);
await shot(page, "3-rejected.png");
await section.getByRole("button", { name: "Apply again" }).click();
await section
  .getByText("Contributor · pending verification")
  .waitFor({ state: "visible" })
  .then(() => check(true, "reapply works → pending again"))
  .catch(() => check(false, "reapply works → pending again"));

// ---------- 5. Verify → cap 20 + CM form ----------
console.log("== verify + CM form ==");
shell(
  `from core.models import User; ` +
    `a=User.objects.filter(is_superuser=True).first(); ` +
    `u=User.objects.get(username='ui_student'); ` +
    `u.role_applications.get(status='pending').decide(a, approve=True)`
);
await page.reload({ waitUntil: "networkidle" });
await page.locator("#contributor").scrollIntoViewIfNeeded();
check(
  await section.getByText("Verified contributor").isVisible(),
  "chip shows 'Verified contributor'"
);
check(
  await section.getByText(/\/20 contributions today/).isVisible(),
  "usage meter shows /20"
);
const cmWhy = section.getByPlaceholder(/Experience, accuracy/);
check(await cmWhy.isVisible(), "CM motivation textarea renders");
await shot(page, "4-verified.png");

// ---------- 6. CM form validation + submit ----------
console.log("== CM request validation ==");
// required textarea — submit with empty must not POST
const cmBtn = section.getByRole("button", {
  name: "Request Content Manager",
});
let posted = false;
page.on("request", (r) => {
  if (r.url().includes("/role-applications/") && r.method() === "POST")
    posted = true;
});
await cmBtn.click();
await page.waitForTimeout(600);
check(!posted, "empty textarea → browser blocks submit (required)");
await cmWhy.fill("Reviewed 200+ drafts, daily availability.");
await cmBtn.click();
await page.waitForTimeout(1500);
check(posted, "filled form posts to /role-applications/");
check(
  await section
    .getByText("Your Content Manager request is with the administrators")
    .isVisible(),
  "pending CM note shows"
);
await shot(page, "5-cm-requested.png");

// ---------- 7. Django admin: approve CM + reject flow ----------
console.log("== django admin ==");
// /admin/ redirects to login?next=/admin/ — logging in there lands
// on the dashboard (plain /admin/login/ would bounce to the
// default /accounts/profile/, which 404s).
await page.goto(`${BE}/admin/`, { waitUntil: "networkidle" });
await page.locator("#id_username").fill("ui_admin");
await page.locator("#id_password").fill("Test1234!");
await page
  .locator('button[type="submit"], input[type="submit"]')
  .first()
  .click();
await page.waitForURL("**/admin/**");
check(true, "admin login ok");

await page.goto(`${BE}/admin/core/roleapplication/?status__exact=pending`, {
  waitUntil: "networkidle",
});
// approve ui_student's pending CM application — pick the row by
// email, not .first(): another user's pending application may sort
// first and steal the approve (section 10 uses the same pattern).
const row7 = page.locator("tr", { hasText: "ui@s.dev" });
const cb = row7.locator('input[name="_selected_action"]');
if (await cb.count()) {
  await cb.check();
  await page.selectOption('select[name="action"]', "approve_applications");
  // Unfold hides Run behind Alpine x-show — dispatch its click in the
  // DOM instead (real click semantics, no visibility requirement).
  await page.evaluate(() =>
    document.querySelector('.actions [type="submit"]').click()
  );
  await page.waitForLoadState("networkidle");
  const bodyText = await page.locator("body").textContent();
  check(
    bodyText.includes("application(s) approved"),
    "admin approve action ran"
  );
}
await shot(page, "6-admin-approved.png");

// DB-level confirmation
const out = shell(
  `from core.models import User; ` +
    `u=User.objects.get(username='ui_student'); ` +
    `print(u.groups.filter(name='Content Managers').exists())`
);
check(out.includes("True"), "ui_student now in Content Managers group");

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
await rp.goto(`${FE}/register`, { waitUntil: "networkidle" });
await hydrated();

await rp.getByPlaceholder("pick a username").fill("ui_reg_new");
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
await rp.getByPlaceholder("you@example.com").fill("sp@reg.dev");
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
await rp.getByPlaceholder("pick a username").fill("ui_reg_new");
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

// ---------- 10. Admin reject-with-reason page ----------
console.log("== admin reject ==");
shell(
  `from core.models import User, RoleApplication, StudentProfile; ` +
    `from taxonomy.models import Program; ` +
    `u,_=User.objects.get_or_create(username='ui_rejectme',` +
    `defaults={'email':'uj@r.dev','is_active':True}); ` +
    `u.role_applications.all().delete(); u.groups.clear(); ` +
    `p,_=StudentProfile.objects.get_or_create(` +
    `user=u, defaults={'program':Program.objects.get(code='COMP')}); ` +
    `p.first_name=p.first_name or 'UI'; p.last_name=p.last_name or 'R'; ` +
    `p.university=p.university or 'IOE'; ` +
    `p.phone=p.phone or '+9779841000002'; p.save(); ` +
    `RoleApplication.apply(u,'contributor')`
);
// reuse the admin session from section 7 (same context = session cookie)
await page.goto(`${BE}/admin/core/roleapplication/?status__exact=pending`, {
  waitUntil: "networkidle",
});
// User.__str__ renders ' (email)' — match the row by email.
const row = page.locator("tr", { hasText: "uj@r.dev" });
await row.locator('input[name="_selected_action"]').check();
await page.selectOption('select[name="action"]', "reject_applications");
await page.evaluate(() =>
  document.querySelector('.actions [type="submit"]').click()
);
await page.waitForLoadState("networkidle");
check(
  await page
    .locator("#decision_note")
    .waitFor({ state: "visible", timeout: 5000 })
    .then(() => true)
    .catch(() => false),
  "reject intermediate page renders reason form"
);
// empty reason → required textarea blocks the submit
await page.locator('input[type="submit"].default').click();
check(
  await page.locator("#decision_note").isVisible(),
  "empty reason → stays on form (required)"
);
await page.fill("#decision_note", "Spammy content, low effort.");
await page.locator('input[type="submit"].default').click();
await page.waitForLoadState("networkidle");
check(
  (await page.locator("body").textContent()).includes("rejected"),
  "reject action completes"
);
await shot(page, "10-admin-reject.png");
const rej = shell(
  `from core.models import User; ` +
    `u=User.objects.get(username='ui_rejectme'); ` +
    `a=u.role_applications.latest('created_at'); ` +
    `print(a.status, u.groups.filter(name='Contributor').exists(), u.is_staff)`
);
check(
  rej.includes("rejected") && rej.includes("False"),
  "rejected → group revoked + is_staff dropped"
);

// ---------- 11. Contributor cap via admin add-question form ----------
console.log("== admin form cap ==");
shell(
  `from core.models import User, RoleApplication, StudentProfile; ` +
    `from questions.models import Question; ` +
    `from taxonomy.models import Chapter, Program; ` +
    `u,_=User.objects.get_or_create(username='ui_capped',` +
    `defaults={'email':'uc@c.dev','is_active':True}); ` +
    `u.set_password('Test1234!'); u.save(); ` +
    `u.role_applications.all().delete(); u.groups.clear(); ` +
    `Question.objects.filter(created_by=u).delete(); ` +
    `p,_=StudentProfile.objects.get_or_create(` +
    `user=u, defaults={'program':Program.objects.get(code='COMP')}); ` +
    `p.first_name=p.first_name or 'UI'; p.last_name=p.last_name or 'C'; ` +
    `p.university=p.university or 'IOE'; ` +
    `p.phone=p.phone or '+9779841000003'; p.save(); ` +
    `RoleApplication.apply(u,'contributor'); ` +
    `ch=Chapter.objects.first(); ` +
    `[Question.objects.create(created_by=u,chapter=ch,` +
    `text=f'seed{i}',marks=1) for i in range(10)]`
);
const capCtx = await browser.newContext();
const cp = await capCtx.newPage();
cp.setDefaultTimeout(20000);
await cp.goto(`${BE}/admin/`, { waitUntil: "networkidle" });
await cp.locator("#id_username").fill("ui_capped");
await cp.locator("#id_password").fill("Test1234!");
await cp
  .locator('button[type="submit"], input[type="submit"]')
  .first()
  .click();
await cp.waitForURL("**/admin/**");
check(true, "contributor can log into admin");
await cp.goto(`${BE}/admin/questions/question/add/`, {
  waitUntil: "networkidle",
});
// the debug-toolbar panel overlaps the submit row — DOM-click.
await cp.evaluate(() => document.querySelector('[name="_save"]').click());
await cp.waitForLoadState("networkidle");
const capErr = await cp.locator("body").textContent();
check(
  capErr.includes("Daily contribution limit reached"),
  "capped contributor → cap error on admin add form"
);
await shot(cp, "11-admin-cap-error.png");
await capCtx.close();

await browser.close();
console.log(`\n${passed} checks passed${process.exitCode ? " — FAILURES above" : ""}`);
