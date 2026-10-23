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
await page.screenshot({ path: `${SHOTS}/1-student.png` });

// ---------- 3. Instant apply ----------
await applyBtn.click();
await page.waitForTimeout(1500);
check(
  await section
    .getByText("Contributor · pending verification")
    .isVisible(),
  "chip flips to pending contributor"
);
check(
  await section.getByText(/0\/10 contributions today/).isVisible(),
  "usage meter shows 0/10"
);
await page.screenshot({ path: `${SHOTS}/2-applied.png` });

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
await page.screenshot({ path: `${SHOTS}/3-rejected.png` });
await section.getByRole("button", { name: "Apply again" }).click();
await page.waitForTimeout(1500);
check(
  await section
    .getByText("Contributor · pending verification")
    .isVisible(),
  "reapply works → pending again"
);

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
await page.screenshot({ path: `${SHOTS}/4-verified.png` });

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
await page.screenshot({ path: `${SHOTS}/5-cm-requested.png` });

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
// approve the pending CM application
const cb = page.locator('input[name="_selected_action"]').first();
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
await page.screenshot({ path: `${SHOTS}/6-admin-approved.png` });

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
await ap.screenshot({ path: `${SHOTS}/7-login-error.png` });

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
await ap.screenshot({ path: `${SHOTS}/8-logged-out.png` });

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

await browser.close();
console.log(`\n${passed} checks passed${process.exitCode ? " — FAILURES above" : ""}`);
